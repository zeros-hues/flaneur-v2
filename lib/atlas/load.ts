import "server-only";
import { sql } from "@/lib/db";
import { PERSON_SYNTHESIS_FIELD_KEY } from "@/lib/processing/synthesis-prompts";
import {
  buildAtlasModel,
  type AtlasArtifactInput,
  type AtlasModel,
  type AtlasPersonInput,
} from "./clusters";

/**
 * Loads active, canonical, strictly 'stamped' People & Artifacts for Page 03: Atlas (FL-03).
 * Dormant bulk-imported records are never placed on the map; only their aggregate count is
 * returned for the quiet substratum footnote.
 */
export async function loadAtlas(): Promise<AtlasModel> {
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    await tx`set local statement_timeout = '10s'`;

    const [peopleRows, artifactRows, dormantCounts] = await Promise.all([
      tx<{
        id: string;
        name: string;
        headline: string | null;
        location: string | null;
        photoUrl: string | null;
        domain: string | null;
        organisation: string | null;
        specimenSnapshotId: string | null;
        concepts: string[] | null;
        synthesisThemes: string[] | null;
        savedAt: string | null;
      }[]>`
        select
          p.id,
          p.name,
          p.headline,
          p.location,
          p.photo_url as "photoUrl",
          to_char(p.first_captured_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "savedAt",
          (
            select rl.domain from public.role rl
            where rl.person_id = p.id
            order by rl.is_primary desc, rl.is_current desc, rl.sort_index asc
            limit 1
          ) as domain,
          (
            select org.display_name from public.role rl
            join public.organisation org on org.id = rl.organisation_id
            where rl.person_id = p.id
            order by rl.is_primary desc, rl.is_current desc, rl.sort_index asc
            limit 1
          ) as organisation,
          (
            select cs.snapshot_id from public.capture_specimen cs
            where cs.person_id = p.id and cs.kind = 'person'
            order by cs.extracted_at desc
            limit 1
          ) as "specimenSnapshotId",
          (
            select array_agg(distinct c.label)
            from public.relationship rel
            join public.concept c on c.id = rel.to_object_id
            where rel.from_object_id = p.id
              and rel.predicate = 'associated_with_concept'
              and rel.state = 'active'
          ) as concepts,
          (
            select array(
              select jsonb_array_elements_text(o.structured_value->'recurring_themes')
            )
            from public.observation o
            join public.object_ref orf on orf.id = o.id and orf.archived_at is null
            where o.subject_id = p.id
              and o.truth_layer = 'inferred'
              and o.field_key = ${PERSON_SYNTHESIS_FIELD_KEY}
              and jsonb_typeof(o.structured_value->'recurring_themes') = 'array'
              and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
            order by o.recorded_at desc
            limit 1
          ) as "synthesisThemes"
        from public.person p
        join public.object_ref r on r.id = p.id
          and r.kind = 'person'
          and r.archived_at is null
          and r.attention_tier = 'stamped'
        where not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
        order by p.first_captured_at desc, p.id asc
        limit 500
      `,
      tx<{
        id: string;
        bodyText: string | null;
        authorHeadline: string | null;
        personId: string | null;
        personName: string | null;
        sourceUrl: string;
        specimenSnapshotId: string | null;
        concepts: string[] | null;
        savedAt: string | null;
      }[]>`
        select
          a.id,
          a.body_text as "bodyText",
          a.author_headline_snapshot as "authorHeadline",
          a.person_id as "personId",
          p.name as "personName",
          a.source_url as "sourceUrl",
          to_char(a.captured_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "savedAt",
          (
            select cs.snapshot_id from public.capture_specimen cs
            where cs.artifact_id = a.id and cs.kind = 'artifact'
            order by cs.extracted_at desc
            limit 1
          ) as "specimenSnapshotId",
          (
            select array_agg(distinct c.label)
            from public.concept_link cl
            join public.concept c on c.id = cl.concept_id
            where cl.artifact_id = a.id
          ) as concepts
        from public.artifact a
        join public.object_ref r on r.id = a.id
          and r.kind = 'artifact'
          and r.archived_at is null
          and r.attention_tier = 'stamped'
        left join public.person p on p.id = a.person_id
        where not exists (select 1 from public.object_alias al where al.former_object_id = a.id)
        order by a.captured_at desc, a.id asc
        limit 500
      `,
      tx<{ kind: string; count: number }[]>`
        select r.kind, count(*)::int as count
        from public.object_ref r
        where r.archived_at is null
          and r.attention_tier = 'dormant'
          and r.kind in ('person', 'artifact')
          and not exists (select 1 from public.object_alias al where al.former_object_id = r.id)
        group by r.kind
      `,
    ]);

    const people: AtlasPersonInput[] = peopleRows.map((row) => ({
      id: row.id,
      name: row.name,
      headline: row.headline,
      location: row.location,
      domain: row.domain,
      organisation: row.organisation,
      specimenSnapshotId: row.specimenSnapshotId,
      photoUrl: row.photoUrl,
      concepts: row.concepts ?? [],
      synthesisThemes: row.synthesisThemes ?? [],
      savedAt: row.savedAt,
    }));

    const artifacts: AtlasArtifactInput[] = artifactRows.map((row) => {
      const firstLine = (row.bodyText ?? "").split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
      return {
        id: row.id,
        title: firstLine || row.authorHeadline || row.sourceUrl,
        authorName: row.personName ?? row.authorHeadline,
        personId: row.personId,
        sourceUrl: row.sourceUrl,
        specimenSnapshotId: row.specimenSnapshotId,
        concepts: row.concepts ?? [],
        savedAt: row.savedAt,
      };
    });

    const dormantPeopleCount = dormantCounts.find((r) => r.kind === "person")?.count ?? 0;
    const dormantArtifactCount = dormantCounts.find((r) => r.kind === "artifact")?.count ?? 0;

    return buildAtlasModel({
      people,
      artifacts,
      dormantPeopleCount,
      dormantArtifactCount,
    });
  });
}
