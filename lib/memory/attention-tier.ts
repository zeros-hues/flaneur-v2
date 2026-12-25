import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { schedulePersonSynthesis } from "../processing/person-synthesis";

export type AttentionTier = "stamped" | "dormant";

export interface PromotionResult {
  objectId: string;
  promoted: boolean;
  kind: string | null;
  promotedAt: string | null;
}

/**
 * Atomically promotes a non-archived dormant memory object ('dormant' -> 'stamped').
 * Idempotent: returns promoted=false if the object is already stamped, archived, or missing.
 */
export async function promoteToStamped(
  sql: postgres.Sql | postgres.TransactionSql,
  objectId: string,
  promotedAt: Date = new Date(),
): Promise<PromotionResult> {
  const q = sql as postgres.TransactionSql;
  const [row] = await q<{ id: string; kind: string; promotedAt: string | null }[]>`
    update public.object_ref
    set attention_tier = 'stamped',
        promoted_at = coalesce(promoted_at, ${promotedAt})
    where id = ${objectId}
      and attention_tier = 'dormant'
      and archived_at is null
    returning id, kind,
      to_char(promoted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "promotedAt"
  `;
  if (!row) {
    return { objectId, promoted: false, kind: null, promotedAt: null };
  }
  return {
    objectId: row.id,
    promoted: true,
    kind: row.kind,
    promotedAt: row.promotedAt,
  };
}

/**
 * Explicitly promotes a dormant person or artifact and optionally records an owner
 * 'reason_for_noticing' user observation in the same transaction.
 */
export async function promoteMemoryWithOptionalNote(
  sql: postgres.TransactionSql,
  input: {
    objectId: string;
    reasonForNoticing?: string | null;
    promotedAt?: Date;
  },
): Promise<PromotionResult & { exists: boolean; observationId: string | null }> {
  const promotedAt = input.promotedAt ?? new Date();
  const [existing] = await sql<{ id: string; kind: string; attentionTier: AttentionTier }[]>`
    select r.id, r.kind, r.attention_tier as "attentionTier"
    from public.object_ref r
    where r.id = ${input.objectId}
      and r.kind in ('person', 'artifact')
      and r.archived_at is null
      and not exists (select 1 from public.object_alias a where a.former_object_id = r.id)
    for update of r
  `;
  if (!existing) {
    return { objectId: input.objectId, exists: false, promoted: false, kind: null, promotedAt: null, observationId: null };
  }

  const promo = await promoteToStamped(sql, existing.id, promotedAt);
  let observationId: string | null = null;
  const note = input.reasonForNoticing?.trim();
  if (note) {
    observationId = randomUUID();
    await sql`
      insert into public.observation (
        id, subject_id, truth_layer, semantic_role, body_text, observed_at, support_status, origin_key
      ) values (
        ${observationId}, ${existing.id}, 'user', 'reason_for_noticing', ${note}, ${promotedAt}, 'verified',
        ${`promote-note-v1:${existing.id}:${observationId}`}
      )
    `;
  }

  if (existing.kind === "person" && (promo.promoted || Boolean(observationId))) {
    await schedulePersonSynthesis(sql, existing.id);
  }

  return {
    objectId: existing.id,
    exists: true,
    promoted: promo.promoted,
    kind: existing.kind,
    promotedAt: promo.promotedAt,
    observationId,
  };
}
