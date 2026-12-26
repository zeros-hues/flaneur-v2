import type postgres from "postgres";
import { EMBEDDING_MODEL } from "../enrich/config";
import { embed, isDailyQuotaError, toVectorLiteral, type EmbedTask } from "../enrich/gemini";
import {
  DORMANT_POST_SYNTHESIS_FIELD_KEY,
  dormantPostSynthesisEmbeddingText,
  dormantPostSynthesisSchema,
  type DormantPostSynthesis,
} from "./synthesis-prompts";

export const DEFAULT_DORMANT_EMBED_BATCH_SIZE = 80;
export const MAX_DORMANT_EMBED_BATCH_SIZE = 100;
export const DEFAULT_EMBED_RPM = 30;
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

export interface DormantPersonEmbedRow {
  id: string;
  name: string;
  headline: string | null;
  location: string | null;
  roleTitle: string | null;
  organisationName: string | null;
}

export interface DormantArtifactEmbedRow {
  id: string;
  bodyText: string | null;
  authorHeadline: string | null;
  hashtags: string[] | null;
  sourceUrl: string;
  synthesisValue?: unknown;
}

export interface DormantEmbedCursor {
  personAfterId: string | null;
  artifactAfterId: string | null;
}

export interface DormantBatchEmbedOptions {
  target?: "both" | "person" | "artifact";
  batchSize?: number;
  maxBatches?: number;
  requestsPerMinute?: number;
  cursor?: Partial<DormantEmbedCursor>;
  dryRun?: boolean;
  embedFn?: (texts: string[], task: EmbedTask) => Promise<number[][]>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (progress: {
    kind: "person" | "artifact";
    batchesExecuted: number;
    embeddedPeople: number;
    embeddedArtifacts: number;
  }) => void;
}

export interface DormantBatchEmbedResult {
  stoppedReason: "completed" | "max_batches" | "daily_quota_exhausted" | "dry_run";
  embeddedPeople: number;
  embeddedArtifacts: number;
  skippedEmpty: number;
  batchesExecuted: number;
  resumeCursor: DormantEmbedCursor;
}

/** Builds a compact, high-signal embedding document for a dormant imported connection. */
export function dormantPersonEmbeddingText(row: DormantPersonEmbedRow): string {
  const parts: string[] = [];
  if (row.name.trim()) parts.push(row.name.trim());
  if (row.headline?.trim()) {
    parts.push(row.headline.trim());
  } else if (row.roleTitle?.trim() || row.organisationName?.trim()) {
    const roleLine = [row.roleTitle?.trim(), row.organisationName?.trim()].filter(Boolean).join(" at ");
    if (roleLine) parts.push(roleLine);
  } else {
    // Only name present — still embeddable for name/identity lookup
  }
  if (row.roleTitle?.trim() && row.organisationName?.trim() && row.headline?.trim()) {
    const combined = `${row.roleTitle.trim()} at ${row.organisationName.trim()}`;
    if (!row.headline.toLowerCase().includes(row.organisationName.trim().toLowerCase())) {
      parts.push(combined);
    }
  }
  if (row.location?.trim()) parts.push(row.location.trim());
  return parts.join(" — ").slice(0, 2000);
}

/** Builds a compact, high-signal embedding document for a dormant imported saved post. */
export function dormantArtifactEmbeddingText(row: DormantArtifactEmbedRow): string {
  if (row.synthesisValue && typeof row.synthesisValue === "object") {
    const raw = row.synthesisValue as Record<string, unknown>;
    const parsed = dormantPostSynthesisSchema.safeParse({
      one_line_thesis: raw.one_line_thesis,
      post_archetype: raw.post_archetype,
      concrete_entities: raw.concrete_entities,
      concepts_and_domains: raw.concepts_and_domains,
      actionable_takeaways: raw.actionable_takeaways,
      inferred_utility: raw.inferred_utility,
    });
    if (parsed.success) {
      return dormantPostSynthesisEmbeddingText({
        authorHeadline: row.authorHeadline,
        bodyText: row.bodyText,
        hashtags: row.hashtags,
        synthesis: parsed.data as DormantPostSynthesis,
      });
    }
  }

  const parts: string[] = [];
  if (row.authorHeadline?.trim()) parts.push(row.authorHeadline.trim());
  if (row.bodyText?.trim()) parts.push(row.bodyText.trim());
  if (row.hashtags?.length) {
    const tags = row.hashtags.map((t) => `#${t.replace(/^#/, "").trim()}`).filter((t) => t.length > 1);
    if (tags.length) parts.push(tags.join(" "));
  }
  return parts.join("\n").slice(0, 6000).trim();
}

/** Proactive interval/token-bucket pacer enforcing max Gemini batch calls per minute. */
export function createRpmPacer(
  requestsPerMinute: number,
  deps: { now?: () => number; sleep?: (ms: number) => Promise<void> } = {},
) {
  const rpm = Math.max(1, requestsPerMinute);
  const minIntervalMs = Math.ceil(60_000 / rpm);
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastCallAt: number | null = null;

  return {
    minIntervalMs,
    async waitTurn(): Promise<number> {
      const current = now();
      if (lastCallAt !== null) {
        const elapsed = current - lastCallAt;
        if (elapsed < minIntervalMs) {
          const waitMs = minIntervalMs - elapsed;
          await sleep(waitMs);
          lastCallAt = now();
          return waitMs;
        }
      }
      lastCallAt = current;
      return 0;
    },
  };
}

/**
 * Dedicated batched, RPM-paced embedding worker for the Dormant Substratum.
 * Completely decoupled from capture-runtime.ts's 1,000-capture window limit so 6,000+
 * dormant people and saved posts can be embedded reliably and resumed cleanly on PerDay limits.
 */
export async function runDormantBatchEmbed(
  connection: ReturnType<typeof postgres>,
  options: DormantBatchEmbedOptions = {},
): Promise<DormantBatchEmbedResult> {
  const target = options.target ?? "both";
  const batchSize = Math.max(
    1,
    Math.min(options.batchSize ?? DEFAULT_DORMANT_EMBED_BATCH_SIZE, MAX_DORMANT_EMBED_BATCH_SIZE),
  );
  const maxBatches = options.maxBatches ?? Number.POSITIVE_INFINITY;
  const embedFn = options.embedFn ?? embed;
  const pacer = createRpmPacer(options.requestsPerMinute ?? DEFAULT_EMBED_RPM, {
    now: options.now,
    sleep: options.sleep,
  });

  const resumeCursor: DormantEmbedCursor = {
    personAfterId: options.cursor?.personAfterId ?? null,
    artifactAfterId: options.cursor?.artifactAfterId ?? null,
  };

  let embeddedPeople = 0;
  let embeddedArtifacts = 0;
  let skippedEmpty = 0;
  let batchesExecuted = 0;

  // 1. Embed dormant people
  if (target === "both" || target === "person") {
    while (batchesExecuted < maxBatches) {
      const afterId = resumeCursor.personAfterId ?? ZERO_UUID;
      const rows = await connection<DormantPersonEmbedRow[]>`
        select p.id, p.name, p.headline, p.location,
               role_pick.title as "roleTitle",
               org.display_name as "organisationName"
        from public.person p
        join public.object_ref r on r.id = p.id
          and r.kind = 'person'
          and r.archived_at is null
          and r.attention_tier = 'dormant'
        left join lateral (
          select title, organisation_id
          from public.role
          where person_id = p.id
          order by is_primary desc, sort_index asc
          limit 1
        ) role_pick on true
        left join public.organisation org on org.id = role_pick.organisation_id
        where p.profile_embedding is null
          and p.id > ${afterId}::uuid
          and not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
        order by p.id asc
        limit ${batchSize}
      `;

      if (rows.length === 0) break;

      const lastSeenId = rows[rows.length - 1]!.id;
      const ready = rows
        .map((row) => ({ id: row.id, text: dormantPersonEmbeddingText(row) }))
        .filter((item) => item.text.length > 0);
      skippedEmpty += rows.length - ready.length;

      if (options.dryRun) {
        resumeCursor.personAfterId = lastSeenId;
        batchesExecuted++;
        if (rows.length < batchSize) break;
        continue;
      }

      if (ready.length > 0) {
        await pacer.waitTurn();
        let vectors: number[][];
        try {
          vectors = await embedFn(
            ready.map((item) => item.text),
            "RETRIEVAL_DOCUMENT",
          );
        } catch (err) {
          if (isDailyQuotaError(err)) {
            return {
              stoppedReason: "daily_quota_exhausted",
              embeddedPeople,
              embeddedArtifacts,
              skippedEmpty,
              batchesExecuted,
              resumeCursor,
            };
          }
          throw err;
        }

        if (vectors.length !== ready.length) {
          throw new Error("DORMANT_EMBED_VECTOR_COUNT_MISMATCH");
        }

        await connection.begin(async (tx) => {
          for (let i = 0; i < ready.length; i++) {
            const vectorLiteral = toVectorLiteral(vectors[i]!);
            await tx`
              update public.person
              set profile_embedding = ${vectorLiteral}::vector,
                  embedding_model = ${EMBEDDING_MODEL}
              where id = ${ready[i]!.id}
                and profile_embedding is null
            `;
          }
        });
        embeddedPeople += ready.length;
      }

      resumeCursor.personAfterId = lastSeenId;
      batchesExecuted++;
      options.onProgress?.({
        kind: "person",
        batchesExecuted,
        embeddedPeople,
        embeddedArtifacts,
      });
      if (rows.length < batchSize) break;
    }
  }

  // 2. Embed dormant artifacts
  if ((target === "both" || target === "artifact") && batchesExecuted < maxBatches) {
    while (batchesExecuted < maxBatches) {
      const afterId = resumeCursor.artifactAfterId ?? ZERO_UUID;
      const rows = await connection<DormantArtifactEmbedRow[]>`
        select a.id, a.body_text as "bodyText", a.author_headline_snapshot as "authorHeadline",
               a.hashtags, a.source_url as "sourceUrl",
               synth.structured_value as "synthesisValue"
        from public.artifact a
        join public.object_ref r on r.id = a.id
          and r.kind = 'artifact'
          and r.archived_at is null
          and r.attention_tier = 'dormant'
        left join lateral (
          select o.structured_value
          from public.observation o
          join public.object_ref orf on orf.id = o.id and orf.archived_at is null
          where o.subject_id = a.id
            and o.field_key = ${DORMANT_POST_SYNTHESIS_FIELD_KEY}
            and o.truth_layer = 'inferred'
            and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
            and not exists (select 1 from public.observation_review rv where rv.observation_id = o.id and rv.decision = 'rejected')
          order by o.recorded_at desc, o.id desc
          limit 1
        ) synth on true
        where a.item_embedding is null
          and a.id > ${afterId}::uuid
          and not exists (select 1 from public.object_alias al where al.former_object_id = a.id)
        order by a.id asc
        limit ${batchSize}
      `;

      if (rows.length === 0) break;

      const lastSeenId = rows[rows.length - 1]!.id;
      const ready = rows
        .map((row) => ({ id: row.id, text: dormantArtifactEmbeddingText(row) }))
        .filter((item) => item.text.length > 0);
      skippedEmpty += rows.length - ready.length;

      if (options.dryRun) {
        resumeCursor.artifactAfterId = lastSeenId;
        batchesExecuted++;
        if (rows.length < batchSize) break;
        continue;
      }

      if (ready.length > 0) {
        await pacer.waitTurn();
        let vectors: number[][];
        try {
          vectors = await embedFn(
            ready.map((item) => item.text),
            "RETRIEVAL_DOCUMENT",
          );
        } catch (err) {
          if (isDailyQuotaError(err)) {
            return {
              stoppedReason: "daily_quota_exhausted",
              embeddedPeople,
              embeddedArtifacts,
              skippedEmpty,
              batchesExecuted,
              resumeCursor,
            };
          }
          throw err;
        }

        if (vectors.length !== ready.length) {
          throw new Error("DORMANT_EMBED_VECTOR_COUNT_MISMATCH");
        }

        await connection.begin(async (tx) => {
          for (let i = 0; i < ready.length; i++) {
            const vectorLiteral = toVectorLiteral(vectors[i]!);
            await tx`
              update public.artifact
              set item_embedding = ${vectorLiteral}::vector,
                  embedding_model = ${EMBEDDING_MODEL}
              where id = ${ready[i]!.id}
                and item_embedding is null
            `;
          }
        });
        embeddedArtifacts += ready.length;
      }

      resumeCursor.artifactAfterId = lastSeenId;
      batchesExecuted++;
      options.onProgress?.({
        kind: "artifact",
        batchesExecuted,
        embeddedPeople,
        embeddedArtifacts,
      });
      if (rows.length < batchSize) break;
    }
  }

  return {
    stoppedReason: options.dryRun
      ? "dry_run"
      : batchesExecuted >= maxBatches
        ? "max_batches"
        : "completed",
    embeddedPeople,
    embeddedArtifacts,
    skippedEmpty,
    batchesExecuted,
    resumeCursor,
  };
}
