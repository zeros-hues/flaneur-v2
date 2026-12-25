// Async Holistic Person Understanding (`synthesis:person_profile_v1`).
// Assembles all non-archived signals for a Person, calls Groq strict JSON structured output,
// persists as append-only `observation(truth_layer='inferred', semantic_role='summary', support_status='partial')`
// with `supersedes_id` chaining + `observation_evidence`, and embeds a dense semantic summary
// into `person.profile_embedding` (`gemini-embedding-001@768`).

import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { EMBEDDING_DIMENSIONS } from "../../db/schema/columns";
import { databaseTimestamp } from "../database-timestamp";
import { EMBEDDING_MODEL, LLM_MODEL } from "../enrich/config";
import { embed, toVectorLiteral } from "../enrich/gemini";
import { migrationId } from "../migration/identity";
import { enqueueInTransaction } from "./enqueue";
import { inputFingerprint } from "./fingerprint";
import {
  PERSON_SYNTHESIS_FIELD_KEY,
  PERSON_SYNTHESIS_PROMPT_VERSION,
  personProfileSynthesisSchema,
  personSynthesisBodyText,
  personSynthesisEmbeddingText,
  synthesizePersonProfile,
  type PersonProfileSynthesis,
  type PersonSynthesisContext,
} from "./synthesis-prompts";

export interface PersonSynthesisProviders {
  synthesize(ctx: PersonSynthesisContext): Promise<PersonProfileSynthesis>;
  embed(texts: string[], task: "RETRIEVAL_DOCUMENT"): Promise<number[][]>;
}

export const livePersonSynthesisProviders: PersonSynthesisProviders = {
  synthesize: synthesizePersonProfile,
  embed,
};

export interface PersonSynthesisLease {
  jobId: string;
  token: string;
  targetId: string;
  snapshotId: string | null;
  inputFingerprint: string;
  expiresAt: number;
}

export interface PersonSynthesisResult {
  context: PersonSynthesisContext;
  synthesis: PersonProfileSynthesis;
  vector: number[];
}

function checkedPersonVector(vector: number[] | undefined): number[] {
  if (
    !vector ||
    vector.length !== EMBEDDING_DIMENSIONS ||
    vector.some((v) => !Number.isFinite(v)) ||
    !vector.some((v) => v !== 0)
  ) {
    throw new Error("INVALID_PERSON_SYNTHESIS_VECTOR");
  }
  return vector;
}

/**
 * Deterministic freshness fingerprint for Holistic Person Synthesis.
 * Changes whenever any profile detail, role, education, skill, headline, linked artifact,
 * verified extracted fact, or owner note changes for the person.
 */
export function personSynthesisFingerprint(ctx: PersonSynthesisContext): string {
  return inputFingerprint(
    {
      person: ctx.person,
      roles: ctx.roles,
      education: ctx.education,
      skills: ctx.skills,
      headlineHistory: ctx.headlineHistory,
      artifacts: ctx.artifacts.map((a) => ({
        id: a.id,
        type: a.type,
        snapshotId: a.snapshotId,
        text: a.text.slice(0, 1200),
      })),
      userNotes: ctx.userNotes,
      extractedFacts: ctx.extractedFacts,
    },
    {
      prompt: PERSON_SYNTHESIS_PROMPT_VERSION,
      model: `${LLM_MODEL}+${EMBEDDING_MODEL}`,
    },
  );
}

/**
 * Filters LLM-returned evidence_refs strictly to valid snapshot/observation UUIDs
 * present in the assembled context, preventing FK failures and duplicate rows.
 */
export function filterGroundedEvidenceRefs(
  refs: PersonProfileSynthesis["evidence_refs"],
  ctx: Pick<PersonSynthesisContext, "validSnapshotIds" | "validObservationIds">,
): PersonProfileSynthesis["evidence_refs"] {
  const validSnaps = new Set(ctx.validSnapshotIds.map((id) => id.toLowerCase()));
  const validObs = new Set(ctx.validObservationIds.map((id) => id.toLowerCase()));
  const seen = new Set<string>();
  const grounded: PersonProfileSynthesis["evidence_refs"] = [];

  for (const ref of refs) {
    const id = ref.source_id.toLowerCase();
    const ok = ref.source_kind === "snapshot" ? validSnaps.has(id) : validObs.has(id);
    if (!ok) continue;
    const key = `${ref.source_kind}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    grounded.push({ ...ref, source_id: id });
  }
  return grounded;
}

/**
 * Reads all active, unarchived, unaliased signals for a Person in one consistent transaction.
 */
export async function readPersonSynthesisContext(
  sql: postgres.TransactionSql,
  personId: string,
): Promise<PersonSynthesisContext | null> {
  const [personRow] = await sql<
    { id: string; name: string; headline: string | null; about: string | null; location: string | null }[]
  >`
    select p.id, p.name, p.headline, p.about, p.location
    from public.person p
    join public.object_ref r on r.id = p.id and r.kind = 'person' and r.archived_at is null
    where p.id = ${personId}
      and not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
    limit 1
  `;
  if (!personRow) return null;

  const roles = await sql<
    {
      title: string;
      organisation: string | null;
      description: string | null;
      startDate: string | null;
      endDate: string | null;
      isCurrent: boolean;
    }[]
  >`
    select r.title, o.display_name as organisation, r.description,
      r.start_date::text as "startDate", r.end_date::text as "endDate", r.is_current as "isCurrent"
    from public.role r
    left join public.organisation o on o.id = r.organisation_id
    where r.person_id = ${personId}
    order by r.sort_index asc, r.id asc
  `;

  const education = await sql<
    {
      school: string;
      degree: string | null;
      fieldOfStudy: string | null;
      startDate: string | null;
      endDate: string | null;
    }[]
  >`
    select e.school, e.degree, e.field_of_study as "fieldOfStudy",
      e.start_date::text as "startDate", e.end_date::text as "endDate"
    from public.education e
    where e.person_id = ${personId}
    order by e.sort_index asc, e.id asc
  `;

  const skillRows = await sql<{ name: string }[]>`
    select name from public.skill where person_id = ${personId} order by name asc
  `;

  const headlineHistory = await sql<{ headline: string; observedAt: string }[]>`
    select headline, to_char(observed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "observedAt"
    from public.headline_history
    where person_id = ${personId}
    order by observed_at desc, id desc
    limit 10
  `;

  const artifactRows = await sql<
    { id: string; type: string; sourceUrl: string; bodyText: string | null; snapshotId: string | null }[]
  >`
    select distinct a.id, a.type::text as type, a.source_url as "sourceUrl", a.body_text as "bodyText",
      (select s.id from public.snapshot s where s.artifact_id = a.id order by s.captured_at desc, s.id desc limit 1) as "snapshotId"
    from public.artifact a
    join public.object_ref ar on ar.id = a.id and ar.archived_at is null
    where not exists (select 1 from public.object_alias al where al.former_object_id = a.id)
      and (
        a.person_id = ${personId}
        or exists (
          select 1 from public.relationship rel
          where rel.from_object_id = a.id and rel.to_object_id = ${personId}
            and rel.predicate in ('authored_by', 'profile_of') and rel.state = 'active'
        )
      )
    order by a.id asc
    limit 20
  `;

  const userObsRows = await sql<{ id: string; role: string; body: string }[]>`
    select distinct o.id, o.semantic_role as role, o.body_text as body
    from public.observation o
    join public.object_ref r on r.id = o.id and r.archived_at is null
    where o.truth_layer = 'user'
      and o.semantic_role in ('note', 'reason_for_noticing')
      and not exists (select 1 from public.observation_review rv where rv.observation_id = o.id and rv.decision = 'rejected')
      and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
      and (
        o.subject_id = ${personId}
        or o.subject_id in (
          select x.encounter_id from public.encounter_object x
          join public.object_ref er on er.id = x.encounter_id and er.archived_at is null
          where x.object_id = ${personId}
        )
      )
    order by o.id asc
    limit 30
  `;

  const legacyNoteRows = await sql<{ id: string; body: string }[]>`
    select n.id, n.body
    from public.note n
    where n.person_id = ${personId}
      and not exists (
        select 1 from public.observation o
        where o.id = n.id or o.structured_value->>'legacy_note_id' = n.id::text
      )
    order by n.created_at desc, n.id asc
    limit 15
  `;

  const extractedRows = await sql<{ id: string; fieldKey: string; body: string }[]>`
    select o.id, coalesce(o.field_key, 'fact') as "fieldKey", o.body_text as body
    from public.observation o
    join public.object_ref r on r.id = o.id and r.archived_at is null
    where o.subject_id = ${personId}
      and o.truth_layer = 'extracted'
      and o.semantic_role = 'fact'
      and o.support_status in ('verified', 'partial')
      and not exists (select 1 from public.observation_review rv where rv.observation_id = o.id and rv.decision = 'rejected')
      and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
    order by o.id asc
    limit 30
  `;

  const directSnapshots = await sql<{ id: string }[]>`
    select id from public.snapshot where person_id = ${personId} order by captured_at desc, id desc limit 10
  `;

  const artifacts = artifactRows
    .filter((a) => Boolean(a.bodyText && a.bodyText.trim().length > 0))
    .map((a) => ({
      id: a.id,
      type: a.type,
      sourceUrl: a.sourceUrl,
      snapshotId: a.snapshotId,
      text: a.bodyText!.trim().slice(0, 1200),
    }));

  const userNotes: PersonSynthesisContext["userNotes"] = [
    ...userObsRows.map((o) => ({
      id: o.id,
      sourceKind: "observation" as const,
      role: o.role,
      body: o.body.trim(),
    })),
    ...legacyNoteRows.map((n) => ({
      id: n.id,
      sourceKind: "legacy_note" as const,
      role: "note",
      body: n.body.trim(),
    })),
  ].filter((n) => n.body.length > 0);

  const validSnapshotIds = Array.from(
    new Set([
      ...directSnapshots.map((s) => s.id),
      ...artifacts.map((a) => a.snapshotId).filter((id): id is string => Boolean(id)),
    ]),
  );

  const validObservationIds = Array.from(
    new Set([...userObsRows.map((o) => o.id), ...extractedRows.map((e) => e.id)]),
  );

  return {
    person: personRow,
    roles,
    education,
    skills: skillRows.map((s) => s.name),
    headlineHistory,
    artifacts,
    userNotes,
    extractedFacts: extractedRows,
    validSnapshotIds,
    validObservationIds,
  };
}

/**
 * Enqueues a fresh `enrich:object:<personId>` job keyed on `personSynthesisFingerprint(ctx)`.
 * Supersedes any older queued/leased synthesis job for this person automatically.
 */
export async function schedulePersonSynthesis(
  sql: postgres.TransactionSql,
  personId: string,
): Promise<{ jobId: string; fingerprint: string } | null> {
  const ctx = await readPersonSynthesisContext(sql, personId);
  if (!ctx) return null;
  const fingerprint = personSynthesisFingerprint(ctx);
  const jobId = await enqueueInTransaction(sql, {
    kind: "enrich",
    snapshotId: ctx.validSnapshotIds[0] ?? null,
    targetId: personId,
    fingerprint,
  });
  return { jobId, fingerprint };
}

/**
 * Persists a validated Holistic Person Synthesis observation (`truth_layer = 'inferred'`,
 * `semantic_role = 'summary'`, `support_status = 'partial'`), superseding any prior
 * `synthesis:person_profile_v1` observation via `supersedes_id`, attaching grounded
 * `observation_evidence` rows, and updating `person.profile_embedding`.
 * Caller must hold `pg_advisory_xact_lock(1790703955, 1)` in `READ COMMITTED`.
 */
export async function applyPersonSynthesis(
  sql: postgres.TransactionSql,
  input: {
    personId: string;
    fingerprint: string;
    synthesis: PersonProfileSynthesis;
    vector: number[];
  },
): Promise<{ observationId: string; supersededId: string | null }> {
  const ctx = await readPersonSynthesisContext(sql, input.personId);
  if (!ctx || personSynthesisFingerprint(ctx) !== input.fingerprint) {
    throw new Error("PERSON_SYNTHESIS_STALE");
  }

  const validated = personProfileSynthesisSchema.parse(input.synthesis);
  const groundedRefs = filterGroundedEvidenceRefs(validated.evidence_refs, ctx);
  const vec = checkedPersonVector(input.vector);

  const originKey = `${PERSON_SYNTHESIS_FIELD_KEY}:${input.personId}:${input.fingerprint}`;
  const observationId = migrationId(originKey);

  const [existingSame] = await sql<{ id: string; supersedesId: string | null }[]>`
    select id, supersedes_id as "supersedesId"
    from public.observation
    where id = ${observationId}
    limit 1
  `;

  let supersededId: string | null = existingSame?.supersedesId ?? null;

  if (!existingSame) {
    const [prior] = await sql<{ id: string }[]>`
      select o.id
      from public.observation o
      join public.object_ref r on r.id = o.id and r.archived_at is null
      where o.subject_id = ${input.personId}
        and o.field_key = ${PERSON_SYNTHESIS_FIELD_KEY}
        and o.id <> ${observationId}
        and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
      order by o.recorded_at desc, o.id desc
      limit 1
    `;
    supersededId = prior?.id ?? null;

    const structuredValue = {
      ...validated,
      evidence_refs: groundedRefs,
      inputFingerprint: input.fingerprint,
      model: LLM_MODEL,
      promptVersion: PERSON_SYNTHESIS_PROMPT_VERSION,
    };

    await sql`
      insert into public.observation
        (id, subject_id, truth_layer, semantic_role, body_text, structured_value,
         field_key, support_status, supersedes_id, origin_key)
      values
        (${observationId}, ${input.personId}, 'inferred', 'summary',
         ${personSynthesisBodyText(validated)}, ${sql.json(structuredValue)},
         ${PERSON_SYNTHESIS_FIELD_KEY}, 'partial', ${supersededId}, ${originKey})
      on conflict do nothing
    `;

    for (const ref of groundedRefs) {
      if (ref.source_kind === "observation" && ref.source_id === observationId) continue;
      const evId = migrationId(`${originKey}:ev:${ref.source_kind}:${ref.source_id}`);
      const snapshotId = ref.source_kind === "snapshot" ? ref.source_id : null;
      const supportingObservationId = ref.source_kind === "observation" ? ref.source_id : null;
      await sql`
        insert into public.observation_evidence
          (id, observation_id, snapshot_id, supporting_observation_id, locator_json, support_role, evidence_version)
        values
          (${evId}, ${observationId}, ${snapshotId}, ${supportingObservationId},
           ${sql.json({ supportsField: ref.supports_field, inputFingerprint: input.fingerprint })},
           'supports', ${PERSON_SYNTHESIS_PROMPT_VERSION})
        on conflict do nothing
      `;
    }
  }

  await sql`
    update public.person
    set profile_embedding = ${toVectorLiteral(vec)}::vector,
        synthesis = ${validated.who_they_are},
        embedding_model = ${EMBEDDING_MODEL},
        enrichment_prompt_version = ${PERSON_SYNTHESIS_PROMPT_VERSION}
    where id = ${input.personId}
  `;

  return { observationId, supersededId };
}

/**
 * Durable lease-fenced worker for `enrich:object:<personId>` Holistic Person Synthesis jobs.
 * Works seamlessly with both snapshot-backed and snapshotless (`snapshot_id IS NULL`) person jobs.
 */
export function personSynthesisWorker(
  connection: ReturnType<typeof postgres>,
  providers: PersonSynthesisProviders = livePersonSynthesisProviders,
  personIds?: string[],
) {
  if (personIds && (!personIds.length || personIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id)))) {
    throw new Error("INVALID_PERSON_SYNTHESIS_SCOPE");
  }

  const claim = async (durationMs = 120_000): Promise<PersonSynthesisLease | null> => {
    if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error("INVALID_LEASE_DURATION");
    return connection.begin("isolation level read committed", async (sql) => {
      const rows = await sql`
        select j.*
        from public.processing_job j
        join public.processing_head h
          on h.scope_key = j.scope_key and h.input_fingerprint = j.input_fingerprint
        join public.object_ref r
          on r.id = j.target_id and r.kind = 'person' and r.archived_at is null
        where j.kind = 'enrich'
          and (${personIds === undefined} or j.target_id = any(${personIds ?? []}))
          and j.attempts < j.max_attempts
          and ((j.state = 'queued' and j.available_at <= now())
               or (j.state = 'leased' and j.leased_until <= clock_timestamp()))
        order by j.available_at, j.id
        limit 1
        for update of j skip locked
      `;
      const row = rows[0];
      if (!row) return null;

      if (row.lease_token) {
        await sql`
          update public.processing_run
          set outcome = 'failed', finished_at = now()
          where lease_token = ${row.lease_token} and outcome = 'running'
        `;
      }

      const token = randomUUID();
      const updated = await sql`
        update public.processing_job
        set state = 'leased',
            attempts = attempts + 1,
            lease_token = ${token},
            leased_until = clock_timestamp() + ${durationMs} * interval '1 millisecond'
        where id = ${row.id}
        returning leased_until
      `;
      await sql`
        insert into public.processing_run (job_id, lease_token, input_fingerprint, outcome)
        values (${row.id}, ${token}, ${row.input_fingerprint}, 'running')
      `;
      return {
        jobId: row.id as string,
        token,
        targetId: row.target_id as string,
        snapshotId: (row.snapshot_id as string | null) ?? null,
        inputFingerprint: row.input_fingerprint as string,
        expiresAt: databaseTimestamp(updated[0]!.leased_until).getTime(),
      };
    });
  };

  const renew = async (lease: PersonSynthesisLease, durationMs = 120_000): Promise<boolean> => {
    const rows = await connection`
      update public.processing_job j
      set leased_until = clock_timestamp() + ${durationMs} * interval '1 millisecond'
      from public.processing_head h
      where h.scope_key = j.scope_key and h.input_fingerprint = j.input_fingerprint
        and j.id = ${lease.jobId} and j.lease_token = ${lease.token}
        and j.input_fingerprint = ${lease.inputFingerprint}
        and j.state = 'leased' and j.leased_until > clock_timestamp()
      returning j.leased_until
    `;
    if (rows.length) lease.expiresAt = databaseTimestamp(rows[0]!.leased_until).getTime();
    return rows.length > 0;
  };

  const fail = async (lease: PersonSynthesisLease, code: string): Promise<boolean> => {
    const safeCode = /^[A-Z0-9_]{1,64}$/.test(code) ? code : "PROCESSING_FAILED";
    return connection.begin("isolation level read committed", async (sql) => {
      const rows = await sql`
        update public.processing_job
        set state = case when attempts >= max_attempts then 'failed' else 'queued' end,
            available_at = now() + least(3600, power(2, attempts)) * interval '1 second',
            lease_token = null, leased_until = null, last_error_code = ${safeCode}
        where id = ${lease.jobId} and state = 'leased'
          and lease_token = ${lease.token} and leased_until > clock_timestamp()
        returning id
      `;
      if (rows.length) {
        await sql`
          update public.processing_run set outcome = 'failed', finished_at = now()
          where lease_token = ${lease.token} and outcome = 'running'
        `;
      }
      return rows.length > 0;
    });
  };

  const complete = async (
    lease: PersonSynthesisLease,
    result: PersonSynthesisResult,
  ): Promise<boolean> => {
    return connection.begin("isolation level read committed", async (sql) => {
      await sql`select pg_advisory_xact_lock(1790703955, 1)`;
      const scopeKey = `enrich:object:${lease.targetId}`;
      await sql`select pg_advisory_xact_lock(hashtextextended(${`processing:${scopeKey}`}, 0))`;

      const rows = await sql`
        select j.id from public.processing_job j
        join public.processing_head h
          on h.scope_key = j.scope_key and h.input_fingerprint = j.input_fingerprint
        where j.id = ${lease.jobId} and j.state = 'leased'
          and j.lease_token = ${lease.token} and j.input_fingerprint = ${lease.inputFingerprint}
          and j.leased_until > clock_timestamp()
        for update of j, h
      `;
      if (!rows.length) return false;

      await applyPersonSynthesis(sql, {
        personId: lease.targetId,
        fingerprint: lease.inputFingerprint,
        synthesis: result.synthesis,
        vector: result.vector,
      });

      const [valid] = await sql`
        select leased_until > clock_timestamp() as current
        from public.processing_job where id = ${lease.jobId}
      `;
      if (!valid?.current) throw new Error("LEASE_EXPIRED_DURING_APPLY");

      await sql`
        update public.processing_job
        set state = 'succeeded', lease_token = null, leased_until = null, last_error_code = null
        where id = ${lease.jobId}
      `;
      await sql`
        update public.processing_run
        set outcome = 'succeeded', finished_at = now(),
            model = ${`${LLM_MODEL}+${EMBEDDING_MODEL}`},
            prompt_version = ${PERSON_SYNTHESIS_PROMPT_VERSION}
        where lease_token = ${lease.token}
      `;
      return true;
    });
  };

  const processOne = async (durationMs = 120_000): Promise<"idle" | "succeeded" | "stale" | "retry_or_failed"> => {
    const lease = await claim(durationMs);
    if (!lease) return "idle";

    let alive = true;
    let pending: Promise<void> | undefined;
    const heartbeat = setInterval(() => {
      if (!pending) {
        pending = renew(lease, durationMs)
          .then((ok) => {
            if (!ok) alive = false;
          }, () => {
            alive = false;
          })
          .finally(() => {
            pending = undefined;
          });
      }
    }, 30_000);

    try {
      const ctx = await connection.begin("isolation level repeatable read read only", (sql) =>
        readPersonSynthesisContext(sql, lease.targetId),
      );
      if (!ctx || personSynthesisFingerprint(ctx) !== lease.inputFingerprint) {
        throw new Error("PERSON_SYNTHESIS_STALE");
      }
      if (!(await renew(lease, durationMs))) throw new Error("PERSON_SYNTHESIS_LEASE_LOST");

      const synthesis = personProfileSynthesisSchema.parse(await providers.synthesize(ctx));
      const embeddingDoc = personSynthesisEmbeddingText(synthesis);
      const vectors = await providers.embed([embeddingDoc], "RETRIEVAL_DOCUMENT");
      if (vectors.length !== 1) throw new Error("INVALID_PERSON_SYNTHESIS_VECTOR_COUNT");
      const vector = checkedPersonVector(vectors[0]);

      if (!alive || !(await renew(lease, durationMs))) {
        throw new Error("PERSON_SYNTHESIS_LEASE_LOST");
      }
      const committed = await complete(lease, { context: ctx, synthesis, vector });
      return committed ? "succeeded" : "stale";
    } catch {
      return (await fail(lease, "PROCESSING_FAILED")) ? "retry_or_failed" : "stale";
    } finally {
      clearInterval(heartbeat);
      await pending;
    }
  };

  return { claim, renew, complete, fail, processOne };
}

export interface PersonSynthesisBatchOptions {
  maxJobs?: number;
  maxRuntimeMs?: number;
  leaseDurationMs?: number;
  personIds?: string[];
  signal?: AbortSignal;
}

export interface PersonSynthesisBatchReport {
  processed: number;
  succeeded: number;
  stale: number;
  retryOrFailed: number;
  stopReason: "idle" | "max_jobs" | "max_runtime" | "aborted";
}

/**
 * Drains queued `enrich:object:<personId>` Holistic Person Synthesis jobs in a bounded batch.
 * Safe to invoke alongside `runCaptureCycle` or from the dedicated `worker:synthesis` runner.
 */
export async function runPersonSynthesisBatch(
  connection: ReturnType<typeof postgres>,
  providers: PersonSynthesisProviders = livePersonSynthesisProviders,
  options: PersonSynthesisBatchOptions = {},
): Promise<PersonSynthesisBatchReport> {
  const maxJobs = Math.max(1, options.maxJobs ?? 5);
  const maxRuntimeMs = Math.max(1_000, options.maxRuntimeMs ?? 30_000);
  const leaseDurationMs = Math.max(10_000, options.leaseDurationMs ?? 120_000);
  const worker = personSynthesisWorker(connection, providers, options.personIds);

  const startedAt = Date.now();
  let processed = 0;
  let succeeded = 0;
  let stale = 0;
  let retryOrFailed = 0;

  while (processed < maxJobs) {
    if (options.signal?.aborted) {
      return { processed, succeeded, stale, retryOrFailed, stopReason: "aborted" };
    }
    if (Date.now() - startedAt >= maxRuntimeMs) {
      return { processed, succeeded, stale, retryOrFailed, stopReason: "max_runtime" };
    }
    const outcome = await worker.processOne(leaseDurationMs);
    if (outcome === "idle") {
      return { processed, succeeded, stale, retryOrFailed, stopReason: "idle" };
    }
    processed += 1;
    if (outcome === "succeeded") succeeded += 1;
    else if (outcome === "stale") stale += 1;
    else retryOrFailed += 1;
  }

  return { processed, succeeded, stale, retryOrFailed, stopReason: "max_jobs" };
}
