import type postgres from "postgres";
import { embed, toVectorLiteral } from "../enrich/gemini";
import type { SemanticCandidate, SemanticConceptMatch } from "./semantic-types";
import { SCORING_CONFIG } from "./scoring-config";

function extractDomain(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

/**
 * Top-K semantic candidate generation in PostgreSQL using pgvector.
 * 
 * Rules:
 * - Query text is embedded using Gemini (RETRIEVAL_QUERY for artifacts/people, SEMANTIC_SIMILARITY for concepts).
 * - Queries are bounded to top-25 per entity type.
 * - Results are ephemeral candidates for Resurface ranking, NEVER graph facts or observations.
 * - If Gemini or pgvector is unavailable, fails gracefully returning [] so retrieval degrades safely.
 */
export async function generateSemanticCandidates(
  sql: postgres.TransactionSql,
  queryText: string,
): Promise<SemanticCandidate[]> {
  if (!queryText.trim()) return [];

  let queryVector: number[] | undefined;
  let conceptQueryVector: number[] | undefined;

  try {
    const [[qVec], [cVec]] = await Promise.all([
      embed([queryText], "RETRIEVAL_QUERY"),
      embed([queryText], "SEMANTIC_SIMILARITY"),
    ]);
    queryVector = qVec;
    conceptQueryVector = cVec;
  } catch {
    // If embedding generation fails (missing key, network offline, etc.), degrade safely to []
    return [];
  }

  if (!queryVector || !conceptQueryVector) return [];

  const qLiteral = sql`${toVectorLiteral(queryVector)}::vector`;
  const cLiteral = sql`${toVectorLiteral(conceptQueryVector)}::vector`;

  // 1. Stamped Artifact Candidates (top 25)
  const artifactRows = await sql<{
    id: string;
    personId: string | null;
    sourceUrl: string | null;
    similarity: number;
  }[]>`
    select a.id, a.person_id as "personId", a.source_url as "sourceUrl",
           1 - (a.item_embedding <=> ${qLiteral}) as similarity
    from public.artifact a
    join public.object_ref r on r.id = a.id and r.kind = 'artifact' and r.archived_at is null and r.attention_tier = 'stamped'
    where a.item_embedding is not null
      and not exists (select 1 from public.object_alias alias where alias.former_object_id = a.id)
    order by a.item_embedding <=> ${qLiteral} asc
    limit 25
  `;

  // 2. Stamped Person Candidates (top 25)
  const personRows = await sql<{
    id: string;
    similarity: number;
  }[]>`
    select p.id,
           1 - (p.profile_embedding <=> ${qLiteral}) as similarity
    from public.person p
    join public.object_ref r on r.id = p.id and r.kind = 'person' and r.archived_at is null and r.attention_tier = 'stamped'
    where p.profile_embedding is not null
      and not exists (select 1 from public.object_alias alias where alias.former_object_id = p.id)
    order by p.profile_embedding <=> ${qLiteral} asc
    limit 25
  `;

  // 3. Concept Candidates (top 25)
  const conceptRows = await sql<{
    id: string;
    label: string;
    similarity: number;
  }[]>`
    select c.id, c.label,
           1 - (c.embedding <=> ${cLiteral}) as similarity
    from public.concept c
    join public.object_ref r on r.id = c.id and r.kind = 'concept' and r.archived_at is null
    where c.embedding is not null
      and not exists (select 1 from public.object_alias alias where alias.former_object_id = c.id)
    order by c.embedding <=> ${cLiteral} asc
    limit 25
  `;

  const candidatesById = new Map<string, SemanticCandidate>();

  // Add Artifacts
  for (const row of artifactRows) {
    const sim = Number(row.similarity);
    candidatesById.set(row.id, {
      id: row.id,
      score: sim,
      kind: "artifact",
      source: "artifact_embedding",
      authorId: row.personId ?? undefined,
      sourceDomain: extractDomain(row.sourceUrl),
    });
  }

  // Add People
  for (const row of personRows) {
    const sim = Number(row.similarity);
    const existing = candidatesById.get(row.id);
    if (!existing || sim > existing.score) {
      candidatesById.set(row.id, {
        id: row.id,
        score: sim,
        kind: "person",
        source: "profile_embedding",
      });
    }
  }

  // Filter strong concepts (>= conceptMatchFloor)
  const strongConcepts = conceptRows.filter((c) => Number(c.similarity) >= SCORING_CONFIG.floors.conceptMatchFloor);
  if (strongConcepts.length > 0) {
    const conceptIds = strongConcepts.map((c) => c.id);
    const conceptMap = new Map(strongConcepts.map((c) => [c.id, { label: c.label, score: Number(c.similarity) }]));

    // Find linked artifacts
    const linkedArtifacts = await sql<{
      artifactId: string;
      conceptId: string;
    }[]>`
      select l.artifact_id as "artifactId", l.concept_id as "conceptId"
      from public.concept_link l
      join public.artifact artifact on artifact.id=l.artifact_id
      join public.object_ref r on r.id = l.artifact_id and r.kind = 'artifact' and r.archived_at is null and r.attention_tier = 'stamped'
      where l.concept_id = any(${conceptIds})
        and (artifact.migration_key not like 'capture-source-v1:%' or artifact.migration_key is null or exists(
          select 1 from public.observation o join public.processing_head h
            on h.scope_key='enrich:object:'||artifact.id::text and h.input_fingerprint=o.structured_value->>'inputFingerprint'
          join public.processing_job job on job.scope_key=h.scope_key and job.input_fingerprint=h.input_fingerprint and job.state='succeeded'
          join public.processing_head parsed on parsed.scope_key='parse:snapshot:'||(o.structured_value->>'snapshotId')
            and parsed.input_fingerprint=o.structured_value->>'parseFingerprint'
          join public.object_ref proof on proof.id=o.id and proof.archived_at is null
          where o.subject_id=artifact.id and o.field_key='capture_concept' and o.truth_layer='inferred'
            and o.structured_value->>'conceptId'=l.concept_id::text
            and not exists(select 1 from public.observation_review review where review.observation_id=o.id)
            and not exists(select 1 from public.observation newer where newer.supersedes_id=o.id)))
      limit 100
    `;

    for (const link of linkedArtifacts) {
      const c = conceptMap.get(link.conceptId);
      if (!c) continue;
      const conceptMatch: SemanticConceptMatch = { conceptId: link.conceptId, label: c.label, score: c.score };
      const existing = candidatesById.get(link.artifactId);
      if (existing) {
        existing.conceptMatches = [...(existing.conceptMatches ?? []), conceptMatch];
      } else {
        candidatesById.set(link.artifactId, {
          id: link.artifactId,
          score: c.score * 0.9, // Concept bridge has slight discount compared to direct match
          kind: "artifact",
          source: "concept_bridge",
          conceptMatches: [conceptMatch],
        });
      }
    }

    // Find people with reviewed concept association
    const associatedPeople = await sql<{
      personId: string;
      conceptId: string;
    }[]>`
      select r.from_object_id as "personId", r.to_object_id as "conceptId"
      from public.relationship r
      join public.object_ref p on p.id = r.from_object_id and p.kind = 'person' and p.archived_at is null and p.attention_tier = 'stamped'
      where r.predicate = 'associated_with_concept' and r.state = 'active'
        and r.to_object_id = any(${conceptIds})
      limit 100
    `;

    for (const assoc of associatedPeople) {
      const c = conceptMap.get(assoc.conceptId);
      if (!c) continue;
      const conceptMatch: SemanticConceptMatch = { conceptId: assoc.conceptId, label: c.label, score: c.score };
      const existing = candidatesById.get(assoc.personId);
      if (existing) {
        existing.conceptMatches = [...(existing.conceptMatches ?? []), conceptMatch];
      } else {
        candidatesById.set(assoc.personId, {
          id: assoc.personId,
          score: c.score * 0.9,
          kind: "person",
          source: "concept_bridge",
          conceptMatches: [conceptMatch],
        });
      }
    }
  }

  return [...candidatesById.values()];
}

export interface DormantSearchResult {
  id: string;
  kind: "person" | "artifact";
  label: string;
  subtitle: string | null;
  sourceUrl: string | null;
  score: number;
  matchBasis: "semantic" | "lexical";
}

export interface DormantSearchOptions {
  limit?: number;
  kinds?: Array<"person" | "artifact">;
  minSemanticFloor?: number;
  embedQuery?: (text: string) => Promise<number[] | null>;
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const DORMANT_STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "for", "with", "at", "by", "from", "about",
  "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did",
  "i", "me", "my", "we", "you", "your", "they", "them", "who", "what", "which", "where", "when", "why", "how",
  "that", "this", "these", "those", "it", "its", "into", "could", "would", "should", "can", "might", "may",
  "saved", "save", "encountered", "remember", "find", "place", "people", "person", "posts", "post", "articles", "article",
  "moved", "worked", "studied",
]);

/** Splits a user query into up to 6 meaningful lowercase tokens for multi-word dormant lexical recall. */
export function extractDormantTokens(queryText: string): string[] {
  const trimmed = queryText.trim();
  if (!trimmed) return [];
  const raw = trimmed.normalize("NFKC").toLocaleLowerCase("en").match(/[\p{L}\p{N}]+/gu) ?? [];
  const meaningful = [...new Set(raw.filter((t) => t.length >= 2 && !DORMANT_STOPWORDS.has(t)))].slice(0, 6);
  if (meaningful.length > 0) return meaningful;
  const fallback = [...new Set(raw.filter((t) => t.length >= 2))].slice(0, 6);
  return fallback.length > 0 ? fallback : [trimmed.toLocaleLowerCase("en")];
}

function lexicalTokenScore(haystack: string, tokens: string[]): number {
  if (!tokens.length) return 0.52;
  const lower = haystack.normalize("NFKC").toLocaleLowerCase("en");
  let matched = 0;
  for (const token of tokens) {
    if (lower.includes(token)) matched += 1;
  }
  const ratio = matched / tokens.length;
  // Keeps multi-token lexical matches ranked above single-token hits (0.50..0.62) without eclipsing strong semantic hits.
  return Math.round((0.50 + 0.12 * ratio) * 1000) / 1000;
}

/**
 * Explicit secondary recall over the Dormant Substratum (bulk-imported Connections & Saved Posts).
 * Bounded by HNSW cosine similarity + lexical fallback so it never scans the full population.
 */
export async function searchDormantArchive(
  sql: postgres.Sql | postgres.TransactionSql,
  queryText: string,
  options: DormantSearchOptions = {},
): Promise<DormantSearchResult[]> {
  const q = sql as postgres.TransactionSql;
  const trimmed = queryText.trim();
  if (!trimmed) return [];

  const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
  const kinds = options.kinds?.length ? options.kinds : (["person", "artifact"] as Array<"person" | "artifact">);
  const minSemanticFloor = options.minSemanticFloor ?? SCORING_CONFIG.floors.minSemanticFloor;
  const includePeople = kinds.includes("person");
  const includeArtifacts = kinds.includes("artifact");

  let queryVector: number[] | null = null;
  try {
    if (options.embedQuery) {
      queryVector = await options.embedQuery(trimmed);
    } else {
      const [vec] = await embed([trimmed], "RETRIEVAL_QUERY");
      queryVector = vec ?? null;
    }
  } catch {
    queryVector = null;
  }

  const byId = new Map<string, DormantSearchResult>();

  if (queryVector) {
    const qLiteral = q`${toVectorLiteral(queryVector)}::vector`;
    if (includePeople) {
      const rows = await q<{
        id: string;
        name: string;
        headline: string | null;
        profileUrl: string | null;
        similarity: number;
      }[]>`
        select p.id, p.name, p.headline, p.profile_url as "profileUrl",
               1 - (p.profile_embedding <=> ${qLiteral}) as similarity
        from public.person p
        join public.object_ref r on r.id = p.id and r.kind = 'person' and r.archived_at is null and r.attention_tier = 'dormant'
        where p.profile_embedding is not null
          and not exists (select 1 from public.object_alias alias where alias.former_object_id = p.id)
        order by p.profile_embedding <=> ${qLiteral} asc
        limit ${limit}
      `;
      for (const row of rows) {
        const score = Number(row.similarity);
        if (score >= minSemanticFloor) {
          byId.set(row.id, {
            id: row.id,
            kind: "person",
            label: row.name,
            subtitle: row.headline,
            sourceUrl: row.profileUrl,
            score,
            matchBasis: "semantic",
          });
        }
      }
    }
    if (includeArtifacts) {
      const rows = await q<{
        id: string;
        bodyText: string | null;
        authorHeadline: string | null;
        sourceUrl: string;
        similarity: number;
      }[]>`
        select a.id, a.body_text as "bodyText", a.author_headline_snapshot as "authorHeadline",
               a.source_url as "sourceUrl",
               1 - (a.item_embedding <=> ${qLiteral}) as similarity
        from public.artifact a
        join public.object_ref r on r.id = a.id and r.kind = 'artifact' and r.archived_at is null and r.attention_tier = 'dormant'
        where a.item_embedding is not null
          and not exists (select 1 from public.object_alias alias where alias.former_object_id = a.id)
        order by a.item_embedding <=> ${qLiteral} asc
        limit ${limit}
      `;
      for (const row of rows) {
        const score = Number(row.similarity);
        if (score >= minSemanticFloor) {
          const preview = (row.bodyText ?? row.sourceUrl).replace(/\s+/g, " ").trim().slice(0, 140);
          byId.set(row.id, {
            id: row.id,
            kind: "artifact",
            label: preview || row.sourceUrl,
            subtitle: row.authorHeadline,
            sourceUrl: row.sourceUrl,
            score,
            matchBasis: "semantic",
          });
        }
      }
    }
  }

  // Bounded tokenized lexical fallback (ensures multi-word name/role/about/education/post hits work before embeddings complete)
  if (byId.size < limit) {
    const tokens = extractDormantTokens(trimmed);
    const patterns = tokens.map((token) => `%${escapeIlike(token)}%`);
    const candidateFetchLimit = Math.min(limit * 3, 60);
    if (includePeople) {
      const rows = await q<{
        id: string;
        name: string;
        headline: string | null;
        about: string | null;
        location: string | null;
        profileUrl: string | null;
        roleText: string | null;
        eduText: string | null;
      }[]>`
        select p.id, p.name, p.headline, p.about, p.location, p.profile_url as "profileUrl",
               (
                 select string_agg(concat_ws(' ', rl.title, org.display_name), ' · ')
                 from public.role rl
                 left join public.organisation org on org.id = rl.organisation_id
                 where rl.person_id = p.id
               ) as "roleText",
               (
                 select string_agg(concat_ws(' ', ed.school, ed.field_of_study, ed.degree), ' · ')
                 from public.education ed
                 where ed.person_id = p.id
               ) as "eduText"
        from public.person p
        join public.object_ref r on r.id = p.id and r.kind = 'person' and r.archived_at is null and r.attention_tier = 'dormant'
        where (
            p.name ilike any(${patterns}) escape '\\'
            or coalesce(p.headline, '') ilike any(${patterns}) escape '\\'
            or coalesce(p.about, '') ilike any(${patterns}) escape '\\'
            or coalesce(p.location, '') ilike any(${patterns}) escape '\\'
            or exists (
              select 1 from public.role rl
              left join public.organisation org on org.id = rl.organisation_id
              where rl.person_id = p.id
                and (rl.title ilike any(${patterns}) escape '\\'
                  or coalesce(org.display_name, '') ilike any(${patterns}) escape '\\'
                  or coalesce(rl.description, '') ilike any(${patterns}) escape '\\')
            )
            or exists (
              select 1 from public.education ed
              where ed.person_id = p.id
                and (coalesce(ed.school, '') ilike any(${patterns}) escape '\\'
                  or coalesce(ed.field_of_study, '') ilike any(${patterns}) escape '\\'
                  or coalesce(ed.degree, '') ilike any(${patterns}) escape '\\')
            )
          )
          and not exists (select 1 from public.object_alias alias where alias.former_object_id = p.id)
        order by p.first_captured_at desc, p.id asc
        limit ${candidateFetchLimit}
      `;
      for (const row of rows) {
        if (!byId.has(row.id)) {
          const haystack = [row.name, row.headline, row.about, row.location, row.roleText, row.eduText]
            .filter(Boolean)
            .join(" ");
          byId.set(row.id, {
            id: row.id,
            kind: "person",
            label: row.name,
            subtitle: row.headline,
            sourceUrl: row.profileUrl,
            score: lexicalTokenScore(haystack, tokens),
            matchBasis: "lexical",
          });
        }
      }
    }
    if (includeArtifacts && byId.size < limit) {
      const rows = await q<{
        id: string;
        bodyText: string | null;
        authorHeadline: string | null;
        sourceUrl: string;
      }[]>`
        select a.id, a.body_text as "bodyText", a.author_headline_snapshot as "authorHeadline",
               a.source_url as "sourceUrl"
        from public.artifact a
        join public.object_ref r on r.id = a.id and r.kind = 'artifact' and r.archived_at is null and r.attention_tier = 'dormant'
        where (
            coalesce(a.body_text, '') ilike any(${patterns}) escape '\\'
            or coalesce(a.author_headline_snapshot, '') ilike any(${patterns}) escape '\\'
          )
          and not exists (select 1 from public.object_alias alias where alias.former_object_id = a.id)
        order by a.captured_at desc, a.id asc
        limit ${candidateFetchLimit}
      `;
      for (const row of rows) {
        if (!byId.has(row.id)) {
          const preview = (row.bodyText ?? row.sourceUrl).replace(/\s+/g, " ").trim().slice(0, 140);
          const haystack = [row.bodyText, row.authorHeadline].filter(Boolean).join(" ");
          byId.set(row.id, {
            id: row.id,
            kind: "artifact",
            label: preview || row.sourceUrl,
            subtitle: row.authorHeadline,
            sourceUrl: row.sourceUrl,
            score: lexicalTokenScore(haystack, tokens),
            matchBasis: "lexical",
          });
        }
      }
    }
  }

  return [...byId.values()]
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id.localeCompare(b.id)))
    .slice(0, limit);
}
