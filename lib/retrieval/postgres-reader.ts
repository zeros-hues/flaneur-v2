import { conceptAssociationOrigin, conceptAssociationProofs } from "../relationships/concept-association";
import { migrationId } from "../migration/identity";
import { patternOwnerNotes } from './pattern-owner-notes';
import type postgres from "postgres";
import { readCandidates, type ReaderData, type ObservationRow, type LocatorRow } from "./reader";
import type { RetrievalReader } from "./pipeline";
import type { Request } from "./evidence";
import type { CapturedSourceRow } from "./captured-source";
import { TEXT_NORMALIZER_VERSION, WEB_NORMALIZER_VERSION, POST_NORMALIZER_VERSION, PROFILE_NORMALIZER_VERSION, GROUPED_PROFILE_NORMALIZER_VERSION } from "../processing/parse-input";
import {addRelationshipFilters} from './postgres-relationships';
import {relationshipKinds} from './relationship-filters';
import { generateSemanticCandidates } from "./postgres-semantic";
import type { SemanticCandidate } from "./semantic-types";

/** Prepared v2 reader only: repeatable-read, read-only; no pool, credentials or application imports. */
export async function readRetrievalTransaction(sql:postgres.TransactionSql,request:Request){
    const kinds = relationshipKinds(request) ?? ["person", "artifact", "encounter"];
    if (!kinds.length || kinds.some((kind) => !["person", "artifact", "encounter"].includes(kind)))
      throw new Error("INVALID_READER_SCOPE");
      // Defined type population: active canonical stamped objects. Dormant bulk imports stay isolated in secondary recall.
      const objects = await sql<ReaderData["objects"]>`select id, kind from public.object_ref r
        where kind = any(${kinds}) and archived_at is null and r.attention_tier = 'stamped'
          and not exists (select 1 from public.object_alias a where a.former_object_id = r.id) order by id`;
      if (objects.length > 5000) throw new Error("READER_POPULATION_LIMIT");
      const observations = await sql<ObservationRow[]>`select o.id, o.subject_id as "subjectId", o.truth_layer as layer,
        o.body_text as text, o.support_status as "supportStatus",o.semantic_role as "semanticRole",
        (r.archived_at is not null or s.archived_at is not null
          or exists (select 1 from public.object_alias a where a.former_object_id in (o.id, o.subject_id))
          or exists (select 1 from public.observation_review v where v.observation_id = o.id)
          or exists (select 1 from public.observation n where n.supersedes_id = o.id)
          or (o.field_key='capture_concept' and o.origin_key like 'capture-semantic-v1:%' and not exists(
            select 1 from public.processing_head head join public.processing_job job
              on job.scope_key=head.scope_key and job.input_fingerprint=head.input_fingerprint and job.state='succeeded'
            join public.processing_head parsed on parsed.scope_key='parse:snapshot:'||(o.structured_value->>'snapshotId')
            where head.scope_key='enrich:object:'||o.subject_id::text
              and head.input_fingerprint=o.structured_value->>'inputFingerprint'
              and parsed.input_fingerprint=o.structured_value->>'parseFingerprint'))
          or (o.field_key in ('synthesis:person_profile_v1','synthesis:artifact_significance_v1') and exists(
            select 1 from public.processing_head head join public.processing_job job
              on job.scope_key=head.scope_key and job.input_fingerprint=head.input_fingerprint and job.state='succeeded'
            where head.scope_key='enrich:object:'||o.subject_id::text
              and head.input_fingerprint <> coalesce(o.structured_value->>'inputFingerprint', '')))
          or (o.field_key='reviewed_trajectory' and o.origin_key like 'explicit-trajectory-v1:%' and exists(
       select 1 from jsonb_array_elements(jsonb_build_array(o.structured_value#>'{request,from}',o.structured_value#>'{request,to}')) endpoint
       where not exists(select 1 from public.concept c join public.object_ref cr on cr.id=c.id and cr.archived_at is null
        where c.id::text=endpoint->>'id' and c.label=endpoint->>'label' and c.kind::text=endpoint->>'kind'
         and not exists(select 1 from public.object_alias a where a.former_object_id=c.id))))
      or (o.field_key='reviewed_career' and o.origin_key like 'reviewed-career-decision-v1:%' and not exists(
        select 1 from public.organisation org join public.object_ref cr on cr.id=org.id and cr.kind='organisation' and cr.archived_at is null
        where org.id::text=o.structured_value->>'to_object_id' and org.display_name=o.structured_value#>>'{request,expectedOrganisation}'
         and not exists(select 1 from public.object_alias a where a.former_object_id=org.id)))
      or (o.field_key='reviewed_concept' and o.origin_key like 'reviewed-concept-decision-v1:%' and not exists(
            select 1 from public.concept c join public.object_ref cr on cr.id=c.id and cr.archived_at is null
            where c.id::text=o.structured_value->>'to_object_id' and c.label=o.structured_value#>>'{request,expectedConcept,label}'
              and c.kind::text=o.structured_value#>>'{request,expectedConcept,kind}'
              and not exists(select 1 from public.object_alias alias where alias.former_object_id=c.id)))) as inactive,
        case when o.field_key like 'capture_field:%' then jsonb_build_object(
          'snapshotId', d.snapshot_id, 'fingerprint', d.input_fingerprint,
          'identityObservationId', d.identity_observation_id, 'representationId', d.representation_id) else null end as derivation
        from public.observation o
        left join public.observation_derivation d on d.observation_id = o.id
        join public.object_ref r on r.id = o.id join public.object_ref s on s.id = o.subject_id
        where s.attention_tier = 'stamped'
        order by o.id`;
      if (observations.length > 50000) throw new Error("READER_EVIDENCE_LIMIT");
      const dependencies = await sql<NonNullable<ReaderData["dependencies"]>>`select observation_id as "observationId",
        supporting_observation_id as "supportingObservationId", support_role as role from public.observation_evidence
        where supporting_observation_id is not null
        union all select observation_id, identity_observation_id, 'supports' from public.observation_derivation`;
      if (dependencies.length > 50000) throw new Error("READER_DEPENDENCY_LIMIT");
      const derivationHeads = await sql<NonNullable<ReaderData["derivationHeads"]>>`select split_part(h.scope_key, ':', 3) as "snapshotId",
        h.input_fingerprint as fingerprint, case when count(o.id) = 1 then min(o.id::text) else null end as "identityObservationId",
        count(o.id) = 1 as "identityActive" from public.processing_head h left join public.observation o
          on h.scope_key = 'parse:snapshot:' || (o.structured_value->>'identity_for_snapshot')
          and o.support_status = 'verified' and o.truth_layer in ('user','source','extracted')
          and exists (select 1 from public.object_ref r where r.id = o.id and r.archived_at is null)
          and exists (select 1 from public.object_ref r where r.id = o.subject_id and r.kind = 'person' and r.archived_at is null)
          and not exists (select 1 from public.object_alias a where a.former_object_id = o.subject_id)
          and not exists (select 1 from public.observation_review v where v.observation_id = o.id)
          and not exists (select 1 from public.observation n where n.supersedes_id = o.id)
          and exists (select 1 from public.encounter e join public.encounter_object x on x.encounter_id = e.id
            where e.snapshot_id::text = o.structured_value->>'identity_for_snapshot'
              and x.object_id = o.subject_id and x.relation = 'noticed')
          and not exists (select 1 from public.encounter e join public.encounter_object x on x.encounter_id = e.id
            join public.object_ref r on r.id = x.object_id where e.snapshot_id::text = o.structured_value->>'identity_for_snapshot'
              and x.relation = 'noticed' and r.kind = 'person' and x.object_id <> o.subject_id)
        where h.scope_key like 'parse:snapshot:%' group by h.scope_key, h.input_fingerprint`;
      const locators = await sql<LocatorRow[]>`select e.id as "evidenceId", e.observation_id as "observationId",
        e.snapshot_id as "snapshotId", r.snapshot_id as "representationSnapshotId", r.id as "representationId", r.text,
        t.start_codepoint as start, t.end_codepoint as end, t.quote, e.excerpt, e.support_role as role
        ,s.source_url as "sourceUrl" from public.observation_evidence e join public.text_evidence t on t.evidence_id = e.id
        join public.snapshot s on s.id=e.snapshot_id
        join public.snapshot_representation r on r.id = t.representation_id order by e.id`;
      const facts = await sql<ReaderData["facts"]>`select x.observation_id as "observationId", 'school' as field, e.school as value
        from public.education_observation x join public.education e on e.id = x.education_id where x.field_key = 'school'
        union all select x.observation_id, 'role', r.title from public.role_observation x
          join public.role r on r.id = x.role_id where x.field_key = 'title'
        union all select x.observation_id, 'organization', o.display_name from public.role_observation x
          join public.role r on r.id = x.role_id join public.organisation o on o.id = r.organisation_id
          where x.field_key = 'organisation_id'
        union all select o.id, o.structured_value->>'retrieval_field', o.structured_value->>'value'
          from public.observation o where o.truth_layer = 'extracted' and o.semantic_role = 'fact'
            and o.field_key = 'capture_field:' || (o.structured_value->>'retrieval_field')
            and o.structured_value->>'retrieval_field' in ('school','role','organization')
            and o.structured_value->>'value' = o.body_text`;
      const encounters = await sql<ReaderData["encounters"]>`select e.id, e.snapshot_id as "snapshotId",
        to_char(e.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "occurredAt",
        false as "clockVerified" from public.encounter e join public.object_ref r on r.id = e.id
        where r.archived_at is null and not exists (select 1 from public.object_alias a where a.former_object_id = e.id)`;
      const links = await sql<ReaderData["links"]>`select encounter_id as "encounterId", object_id as "objectId", relation
        from public.encounter_object order by encounter_id, object_id, relation`;
      const legacyNotes=await sql<NonNullable<ReaderData["legacyNotes"]>>`select n.id,n.person_id as "personId",
        n.artifact_id as "artifactId",n.snapshot_id as "snapshotId",n.body from public.note n
        where not exists(select 1 from public.observation o where o.id=n.id or o.structured_value->>'legacy_note_id'=n.id::text)
        and not exists(select 1 from public.encounter e join public.object_ref er on er.id=e.id
          where e.snapshot_id=n.snapshot_id and (er.archived_at is not null
            or exists(select 1 from public.object_alias ea where ea.former_object_id=e.id)))
        order by n.id limit 50001`;
      if (legacyNotes.length>50000 || locators.length > 50000 || facts.length > 50000 || links.length > 50000 || encounters.length > 5000 || derivationHeads.length > 5000)
        throw new Error("READER_EVIDENCE_LIMIT");
      const capturedSources = await sql<CapturedSourceRow[]>`select r.id, r.snapshot_id as "snapshotId",
        r.normalizer_version as "normalizerVersion", r.text, r.text_hash as "textHash",
        s.artifact_id as "artifactId", e.id as "encounterId", s.source_url as "sourceUrl",
        s.content_hash as "contentHash", s.adapter_id as "adapterId",s.parser_version as "parserVersion",
        case when s.adapter_id='web' then 'article' when s.capture_type = 'profile' then 'profile_page' else 'social_post' end as kind,
        j.input_fingerprint as fingerprint
        from public.snapshot_representation r join public.snapshot s on s.id=r.snapshot_id
        join public.capture_request request on request.snapshot_id=s.id
        join public.encounter e on e.id=request.encounter_id and e.snapshot_id=s.id
        join public.artifact a on a.id=s.artifact_id and a.migration_key like 'capture-source-v1:%'
        join public.object_ref ar on ar.id=a.id and ar.kind='artifact' and ar.archived_at is null and ar.attention_tier='stamped'
        join public.object_ref er on er.id=e.id and er.archived_at is null
        join public.processing_head h on h.scope_key='parse:snapshot:' || s.id::text
        join public.processing_job j on j.scope_key=h.scope_key and j.input_fingerprint=h.input_fingerprint
          and j.snapshot_id=s.id and j.kind='parse' and j.state='succeeded'
        where r.normalizer_version=case when s.adapter_id='web' then ${WEB_NORMALIZER_VERSION} || ':article'
          when s.capture_type='profile' and s.parser_version=${GROUPED_PROFILE_NORMALIZER_VERSION} then ${GROUPED_PROFILE_NORMALIZER_VERSION} || ':profile_page'
          when s.capture_type='profile' and s.parser_version=${PROFILE_NORMALIZER_VERSION} then ${PROFILE_NORMALIZER_VERSION} || ':profile_page'
          when s.capture_type='post' and s.parser_version=${POST_NORMALIZER_VERSION} then ${POST_NORMALIZER_VERSION} || ':social_post'
          else ${TEXT_NORMALIZER_VERSION} || ':' || case when s.capture_type='profile' then 'profile_page' else 'social_post' end end
          and exists(select 1 from public.encounter_object x where x.encounter_id=e.id and x.object_id=a.id and x.relation='source')
          and not exists(select 1 from public.object_alias alias where alias.former_object_id in (a.id,e.id))
        order by r.id limit 50001`;
      if (capturedSources.length > 50000) throw new Error("READER_EVIDENCE_LIMIT");
      const output=readCandidates({ objects, observations, locators, facts, encounters, links, derivationHeads, dependencies,legacyNotes,capturedSources });
      if (request.mode !== "reflect") {
        const candidateById = new Map(output.candidates.map((c) => [c.id, c]));
        const personIds = objects.filter((o) => o.kind === "person").map((o) => o.id);
        const artifactIds = objects.filter((o) => o.kind === "artifact").map((o) => o.id);
        const safeHttpUrl = (raw: string | null | undefined): string | undefined => {
          if (!raw) return undefined;
          try {
            const url = new URL(raw);
            if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
          } catch { /* ignore invalid url */ }
          return undefined;
        };

        if (personIds.length > 0) {
          const [personRows, roleRows, eduRows] = await Promise.all([
            sql<{ id: string; name: string; headline: string | null; about: string | null; location: string | null; profileUrl: string | null }[]>`
              select p.id, p.name, p.headline, p.about, p.location, p.profile_url as "profileUrl"
              from public.person p
              where p.id = any(${personIds})
            `,
            sql<{ personId: string; title: string; description: string | null; company: string | null }[]>`
              select r.person_id as "personId", r.title, r.description, o.display_name as company
              from public.role r
              left join public.organisation o on o.id = r.organisation_id
              where r.person_id = any(${personIds})
              order by r.sort_index asc
            `,
            sql<{ personId: string; school: string | null; degree: string | null; fieldOfStudy: string | null }[]>`
              select e.person_id as "personId", e.school, e.degree, e.field_of_study as "fieldOfStudy"
              from public.education e
              where e.person_id = any(${personIds})
              order by e.sort_index asc
            `,
          ]);
          const rolesByPerson = new Map<string, string[]>();
          for (const r of roleRows) {
            const parts = [r.title, r.company ? `at ${r.company}` : null, r.description].filter(Boolean).join(" — ");
            if (!parts) continue;
            const list = rolesByPerson.get(r.personId) ?? [];
            list.push(parts);
            rolesByPerson.set(r.personId, list);
          }
          const eduByPerson = new Map<string, string[]>();
          for (const e of eduRows) {
            const parts = [e.degree, e.fieldOfStudy, e.school].filter(Boolean).join(", ");
            if (!parts) continue;
            const list = eduByPerson.get(e.personId) ?? [];
            list.push(parts);
            eduByPerson.set(e.personId, list);
          }
          for (const p of personRows) {
            const candidate = candidateById.get(p.id);
            if (!candidate) continue;
            const parts = [
              p.name,
              p.headline,
              p.location,
              p.about,
              ...(rolesByPerson.get(p.id) ?? []),
              ...(eduByPerson.get(p.id) ?? []),
            ]
              .map((v) => v?.trim())
              .filter((v): v is string => Boolean(v));
            if (!parts.length) continue;
            const sourceUrl = safeHttpUrl(p.profileUrl);
            candidate.evidence.push({
              id: `person-profile:${p.id}`,
              objectId: p.id,
              text: parts.join(" · "),
              layer: "extracted",
              verified: false,
              provenance: {
                supportStatus: "profile_projection",
                ...(sourceUrl ? { sourceUrl } : {}),
              },
            });
          }
        }

        if (artifactIds.length > 0) {
          const artifactRows = await sql<{ id: string; bodyText: string | null; authorHeadline: string | null; sourceUrl: string | null }[]>`
            select a.id, a.body_text as "bodyText", a.author_headline_snapshot as "authorHeadline", a.source_url as "sourceUrl"
            from public.artifact a
            where a.id = any(${artifactIds})
              and (coalesce(length(trim(a.body_text)), 0) > 0 or coalesce(length(trim(a.author_headline_snapshot)), 0) > 0)
          `;
          for (const a of artifactRows) {
            const candidate = candidateById.get(a.id);
            if (!candidate) continue;
            // Skip duplicate projection when captured_source already supplies the normalized snapshot text.
            if (candidate.evidence.some((e) => e.id.startsWith("captured-source:"))) continue;
            const text = [a.bodyText?.trim(), a.authorHeadline?.trim()].filter(Boolean).join(" · ");
            if (!text) continue;
            const sourceUrl = safeHttpUrl(a.sourceUrl);
            candidate.evidence.push({
              id: `artifact-body:${a.id}`,
              objectId: a.id,
              text,
              layer: "source",
              verified: false,
              provenance: {
                supportStatus: "artifact_projection",
                ...(sourceUrl ? { sourceUrl } : {}),
              },
            });
          }
        }
      }
      await addRelationshipFilters(sql,request,output.candidates);
      if (request.mode === "resurface") {
        const queryText = request.question || request.terms.join(" ");
        let semanticCandidates: SemanticCandidate[] = [];
        if (request.semanticScorer) {
          try {
            semanticCandidates = await request.semanticScorer.scoreCandidates(queryText);
          } catch {
            semanticCandidates = [];
          }
        } else {
          try {
            semanticCandidates = await generateSemanticCandidates(sql, queryText);
          } catch {
            semanticCandidates = [];
          }
        }
        if (semanticCandidates.length > 0) {
          const semanticById = new Map(semanticCandidates.map((c) => [c.id, c]));
          for (const candidate of output.candidates) {
            const match = semanticById.get(candidate.id);
            if (match) {
              candidate.semanticScore = match.score;
              if (match.conceptMatches?.length) {
                candidate.semanticConceptMatches = match.conceptMatches;
              }
              if (match.authorId) {
                candidate.authorId = match.authorId;
              }
              if (match.sourceDomain) {
                candidate.sourceDomain = match.sourceDomain;
              }
            }
          }
        }
      }
      if (request.mode === "reflect") {
        const peopleRows = await sql<{ id: string; name: string; headline: string | null; location: string | null }[]>`
          select p.id, p.name, p.headline, p.location
          from public.person p
          join public.object_ref r on r.id = p.id
          where r.archived_at is null and r.attention_tier = 'stamped'
            and not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
          order by p.id
        `;

        const roleRows = await sql<{ personId: string; id: string; title: string; description: string | null; domain: string | null; classificationConfidence: number | null; classificationProvenance: string | null; organisationName: string | null }[]>`
          select r.person_id as "personId", r.id, r.title, r.description, r.domain, r.domain_confidence as "classificationConfidence", r.enrichment_prompt_version as "classificationProvenance", o.display_name as "organisationName"
          from public.role r
          left join public.organisation o on o.id = r.organisation_id
          join public.object_ref ref on ref.id = r.person_id and ref.archived_at is null and ref.attention_tier = 'stamped'
          where not exists (select 1 from public.object_alias a where a.former_object_id = r.person_id)
          order by r.sort_index
        `;

        const educationRows = await sql<{ personId: string; school: string | null; fieldOfStudy: string | null; degree: string | null }[]>`
          select e.person_id as "personId", e.school, e.field_of_study as "fieldOfStudy", e.degree
          from public.education e
          join public.object_ref ref on ref.id = e.person_id and ref.archived_at is null and ref.attention_tier = 'stamped'
          where not exists (select 1 from public.object_alias a where a.former_object_id = e.person_id)
          order by e.sort_index
        `;

        const noteRows = await sql<{ id: string; personId: string | null; artifactId: string | null; artifactAuthorPersonId: string | null; body: string }[]>`
          select n.id, n.person_id as "personId", n.artifact_id as "artifactId", a.person_id as "artifactAuthorPersonId", n.body
          from public.note n
          left join public.artifact a on a.id = n.artifact_id
          order by n.created_at
        `;

        const reviewedConceptRows = await sql<{ id: string; personId: string; conceptId: string; conceptLabel: string }[]>`
          select r.id, r.from_object_id as "personId", c.id as "conceptId", c.label as "conceptLabel"
          from public.relationship r
          join public.concept c on c.id = r.to_object_id
          join public.object_ref ref on ref.id = r.from_object_id and ref.kind = 'person' and ref.archived_at is null and ref.attention_tier = 'stamped'
          where r.predicate = 'associated_with_concept' and r.state = 'active'
            and r.origin_key='reviewed-concept-v1:'||r.from_object_id::text||':'||r.to_object_id::text
            and not exists(select 1 from public.object_alias a where a.former_object_id=r.from_object_id)
          order by r.id limit 5001
        `;

        const rolesByPerson = new Map<string, (typeof roleRows)[number][]>();
        for (const row of roleRows) {
          if (!rolesByPerson.has(row.personId)) rolesByPerson.set(row.personId, []);
          rolesByPerson.get(row.personId)!.push(row);
        }

        const eduByPerson = new Map<string, (typeof educationRows)[number][]>();
        for (const row of educationRows) {
          if (!eduByPerson.has(row.personId)) eduByPerson.set(row.personId, []);
          eduByPerson.get(row.personId)!.push(row);
        }

        const notesByPerson = new Map<string, { id: string; body: string; targetKind: "person" | "artifact" }[]>();
        for (const row of noteRows) {
          const targetId = row.personId ?? row.artifactAuthorPersonId;
          if (targetId) {
            if (!notesByPerson.has(targetId)) notesByPerson.set(targetId, []);
            const existing = notesByPerson.get(targetId)!;
            if (!existing.some((e) => e.id === row.id)) {
              existing.push({ id: row.id, body: row.body, targetKind: row.personId ? "person" : "artifact" });
            }
          }
        }

        const conceptsByPerson = new Map<string, NonNullable<import('./pattern-types').PatternInputPerson['reviewedConcepts']>>();
        if (reviewedConceptRows.length > 5000) throw new Error("RELATIONSHIP_EDGE_LIMIT");
        for (const row of reviewedConceptRows) {
          if (row.id !== migrationId(conceptAssociationOrigin(row.personId, row.conceptId)))
            throw new Error("RELATIONSHIP_EDGE_CONFLICT");
          const proof = (await conceptAssociationProofs(sql, row.id)).find(proof => proof.current);
          if (!proof) continue;
          if (!conceptsByPerson.has(row.personId)) conceptsByPerson.set(row.personId, []);
          conceptsByPerson.get(row.personId)!.push({ conceptId: row.conceptId, conceptLabel: proof.conceptAtDecision.label,
            reason: proof.reason, observationId: proof.id, relationshipId: row.id });
        }

        const patternPeople: import("./pattern-types").PatternInputPerson[] = [];
        let indexedCount = 0;

        for (const p of peopleRows) {
          const roles = rolesByPerson.get(p.id) ?? [];
          const education = eduByPerson.get(p.id) ?? [];
          const candidate = output.candidates.find(candidate => candidate.id === p.id);
          const notes = [...(notesByPerson.get(p.id) ?? []), ...(candidate ? patternOwnerNotes(candidate,
            { objects, observations, locators, facts, encounters, links, derivationHeads, dependencies }) : [])];
          const reviewedConcepts = conceptsByPerson.get(p.id) ?? [];

          const patternPerson: import("./pattern-types").PatternInputPerson = {
            id: p.id,
            name: p.name,
            headline: p.headline,
            location: p.location,
            roles: roles.map((r) => ({
              id: r.id,
              title: r.title,
              description: r.description,
              classificationConfidence: r.classificationConfidence,
              classificationProvenance: r.classificationProvenance,
              legacyStatus: "legacy_unverified",
              domain: r.domain,
              organisationName: r.organisationName,
            })),
            education: education.map((e) => ({
              school: e.school,
              fieldOfStudy: e.fieldOfStudy,
              degree: e.degree,
            })),
            notes: notes.map((n) => ({
              id: n.id,
              body: n.body,
              targetKind: n.targetKind,
            })),
            reviewedConcepts,
          };

          patternPeople.push(patternPerson);

          const hasSupportingData =
            Boolean(p.headline?.trim()) ||
            roles.length > 0 ||
            education.length > 0 ||
            notes.length > 0 ||
            reviewedConcepts.length > 0;

          if (hasSupportingData) {
            indexedCount++;
          }

          const cand = output.candidates.find((c) => c.id === p.id);
          if (cand) {
            cand.patternInput = patternPerson;
            cand.completeFields = [...new Set([...(cand.completeFields ?? []), "patterns"])];
          }
        }

        request.patternInputData = patternPeople;
        const personCandidates = output.candidates.filter((c) =>
          peopleRows.some((p) => p.id === c.id)
        );
        output.candidates = personCandidates;
        output.population = {
          defined: true,
          total: peopleRows.length,
          indexed: indexedCount,
        };
      }
      return {output};
}
export function postgresRetrievalReader(connection:ReturnType<typeof postgres>):RetrievalReader{
  return {async read(request){
    const result=await connection.begin("isolation level repeatable read read only",async sql=>{
      await sql`set local statement_timeout = '15s'`;
      const [guard]=await sql`select current_setting('transaction_read_only') as read_only`;
      if(guard?.read_only!=="on")throw new Error("READER_NOT_READ_ONLY");
      return readRetrievalTransaction(sql,request);
    });return result.output;
  } };
}
