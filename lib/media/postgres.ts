import type postgres from 'postgres';
import { MEDIA_CONTRACT, mediaSelection, mediaReceipt, type MediaParent, type MediaRecord } from './contracts';
import type { MediaStore } from './service';
import { z } from 'zod';

/** Supplied connection only. No environment/pool creation, schema installation or enrollment writer. */
export function postgresMediaStore(connection: ReturnType<typeof postgres>, rawEnrollmentId: string): MediaStore {
  const enrollmentId = z.uuid().parse(rawEnrollmentId);
  return { async transaction(work) {
    const result = await connection.begin('isolation level read committed', async sql => {
      await sql`set local statement_timeout='20s'`; await sql`set local lock_timeout='5s'`;
      // Preservation has no processing scopes. Never acquire a processing lock after this graph lock.
      await sql`select pg_advisory_xact_lock(1790703955,1)`;
      await sql`select pg_advisory_xact_lock(1790703955,3)`;
      async function find(where: 'id' | 'capture_request_id', value: string): Promise<MediaRecord | null> {
        const rows = await sql`select i.*, s.state,s.generation,s.upload_until,s.selection,r.body as receipt
          from public.snapshot_media_intent i join public.snapshot_media_state s on s.intent_id=i.id
          left join public.snapshot_media_receipt r on r.intent_id=i.id
          where ${sql(`i.${where}`)}=${value}`;
        const row = rows[0]; if (!row) return null;
        return { id: row.id, requestId: row.capture_request_id, snapshotId: row.snapshot_id, encounterId: row.encounter_id,
          parentHash: row.parent_hash, contentHash: row.content_hash, registrationHash: row.registration_hash,
          selectionHash: row.selection_hash, selectedAt: new Date(row.selected_at).toISOString(),
          registeredAt: new Date(row.registered_at).toISOString(), uploadUntil: new Date(row.upload_until).toISOString(),
          generation: row.generation, state: row.state, selection: row.selection === null ? null : mediaSelection.parse(row.selection),
          receipt: row.receipt === null ? null : mediaReceipt.parse(row.receipt) };
      }
      return { value: await work({
        async now() { const [row] = await sql`select clock_timestamp() as now`; return new Date(row!.now).toISOString(); },
        async parent(requestId) {
          const [row] = await sql`select r.id as request_id,r.snapshot_id,r.encounter_id,r.payload_hash,r.source_url,r.received_at,
            s.content_gzip,s.content_hash,
            (s.capture_type='post' and s.adapter_id='linkedin' and er.archived_at is null and not exists(select 1 from public.object_alias a where a.former_object_id=e.id)
              and (s.artifact_id is null or exists(select 1 from public.object_ref ar where ar.id=s.artifact_id and ar.archived_at is null
                and not exists(select 1 from public.object_alias a where a.former_object_id=ar.id)))) as active,
            (e.source_context#>>'{mediaEnrollment,contract}'=${MEDIA_CONTRACT}
              and e.source_context#>>'{mediaEnrollment,id}'=${enrollmentId}) is true as enrolled
            from public.capture_request r join public.snapshot s on s.id=r.snapshot_id
            join public.encounter e on e.id=r.encounter_id and e.snapshot_id=s.id
            join public.object_ref er on er.id=e.id and er.kind='encounter' where r.id=${requestId}`;
          return row ? { requestId: row.request_id, snapshotId: row.snapshot_id, encounterId: row.encounter_id,
            payloadHash: row.payload_hash, contentHash: row.content_hash, contentGzip: row.content_gzip,
            sourceUrl: row.source_url, receivedAt: new Date(row.received_at).toISOString(), active: row.active, enrolled: row.enrolled } as MediaParent : null;
        },
        find: id => find('id', id), findParent: id => find('capture_request_id', id),
        async payload(id) {
          const [row] = await sql`select bytes from public.snapshot_media_payload where intent_id=${id} and octet_length(bytes)<=2000000`;
          return row ? row.bytes as Buffer : null;
        },
        async insert(r) {
          await sql`insert into public.snapshot_media_intent
            (id,capture_request_id,snapshot_id,encounter_id,parent_hash,content_hash,registration_hash,selection_hash,selected_at,registered_at)
            values(${r.id},${r.requestId},${r.snapshotId},${r.encounterId},${r.parentHash},${r.contentHash},${r.registrationHash},${r.selectionHash},${r.selectedAt},${r.registeredAt})`;
          await sql`insert into public.snapshot_media_state(intent_id,state,generation,upload_until,selection)
            values(${r.id},${r.state},${r.generation},${r.uploadUntil},${sql.json(r.selection!)})`;
        },
        async capacity() {
          const [row] = await sql`select count(*)::int as images,coalesce(sum(octet_length(bytes)),0)::text as bytes from public.snapshot_media_payload`;
          return { images: row!.images, bytes: Number(row!.bytes) };
        },
        async store(record, receipt, bytes) {
          await sql`insert into public.snapshot_media_receipt(intent_id,body,byte_hash,byte_length)
            values(${record.id},${sql.json({ ...receipt })},${receipt.byteHash},${receipt.byteLength})`;
          await sql`insert into public.snapshot_media_payload(intent_id,bytes) values(${record.id},${bytes})`;
          const rows = await sql`update public.snapshot_media_state set state='stored'
            where intent_id=${record.id} and state='registered' and generation=${record.generation} returning intent_id`;
          if (rows.length !== 1) throw new Error('MEDIA_COMMIT_FENCED');
        },
        async retire(id, state, generation, erase) {
          const rows = await sql`update public.snapshot_media_state set state=${state},generation=${generation},
            selection=case when ${erase} then null else selection end where intent_id=${id} returning intent_id`;
          if (rows.length !== 1) throw new Error('MEDIA_RETIRE_FENCED');
          if (erase) await sql`delete from public.snapshot_media_payload where intent_id=${id}`;
        },
      }) };
    });
    return result.value;
  } };
}
