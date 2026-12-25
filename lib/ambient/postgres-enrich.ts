// Server-side Opt-In Ambient Profile Enrichment.
// Strict guarantees:
// 1. Closed-world: ONLY enriches an existing active public.person (NEVER creates strangers).
// 2. Tier-preserving: NEVER modifies object_ref.attention_tier ('dormant' stays 'dormant').
// 3. Encounter-free: NEVER fabricates capture encounter rows.
// 4. Additive-only: NEVER wipes existing Connections.csv roles/education on partially scrolled DOM.

import { createHash, randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import type postgres from "postgres";
import {
  CONNECTIONS_CSV_ADAPTER_ID,
  CONNECTIONS_CSV_URL_IDENTITY_KIND,
  normalizeLinkedinProfileUrl,
  slugifyOrganisation,
} from "../import/connections-csv";
import { schedulePersonSynthesis } from "../processing/person-synthesis";
import { extractBilletSpecimen, persistCaptureSpecimen } from "../processing/specimen";
import { parseAmbientProfileHtml } from "./profile-parser";

export const AMBIENT_PARSER_VERSION = "ambient-profile-v1";
export const DEFAULT_AMBIENT_COOLDOWN_DAYS = 30;
const SCROLL_FOLLOWUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export interface AmbientEligibilityResult {
  eligible: boolean;
  reason: "eligible" | "invalid_url" | "unknown" | "archived" | "recent";
  normalizedUrl: string | null;
  personId: string | null;
  attentionTier: "stamped" | "dormant" | null;
  lastSyncedAt: string | null;
}

export interface AmbientEnrichInput {
  profileUrl: string;
  html: string;
  extensionVersion: string;
  clientCapturedAt: string;
  isScrollFollowUp?: boolean;
  now?: Date;
}

export interface AmbientEnrichOutcome {
  status: "enriched" | "skipped";
  reason: string;
  personId: string | null;
  snapshotId: string | null;
  attentionTier: "stamped" | "dormant" | null;
  addedRoles: number;
  addedEducation: number;
  addedSkills: number;
  specimenSaved: boolean;
  synthesisScheduled: boolean;
  sectionsCovered: string[];
}

interface MatchedPersonRow {
  id: string;
  name: string;
  headline: string | null;
  about: string | null;
  location: string | null;
  archivedAt: Date | string | null;
  attentionTier: string;
  lastProfileSyncAt: Date | string | null;
}

async function lookupKnownPerson(
  sql: postgres.Sql | postgres.TransactionSql,
  normalizedUrl: string,
): Promise<MatchedPersonRow | null> {
  const q = sql as postgres.TransactionSql;
  const trimmedNoSlash = normalizedUrl.replace(/\/+$/, "");
  const externalKey = sha256(normalizedUrl);

  const [row] = await q<MatchedPersonRow[]>`
    select
      p.id,
      p.name,
      p.headline,
      p.about,
      p.location,
      r.archived_at as "archivedAt",
      r.attention_tier as "attentionTier",
      p.last_profile_sync_at as "lastProfileSyncAt"
    from public.person p
    join public.object_ref r on r.id = p.id and r.kind = 'person'
    where not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
      and (
        lower(p.profile_url) = ${normalizedUrl}
        or lower(p.profile_url) = ${trimmedNoSlash}
        or exists (
          select 1 from public.source_identity si
          where si.object_id = p.id
            and si.adapter_id = ${CONNECTIONS_CSV_ADAPTER_ID}
            and si.identity_kind = ${CONNECTIONS_CSV_URL_IDENTITY_KIND}
            and si.external_key = ${externalKey}
        )
      )
    order by (r.archived_at is null) desc, p.first_captured_at asc
    limit 1
  `;

  return row ?? null;
}

/** Checks whether a LinkedIn profile URL belongs to a known Flaneur person needing ambient enrichment. */
export async function checkAmbientEligibility(
  sql: postgres.Sql | postgres.TransactionSql,
  rawProfileUrl: string,
  options: { cooldownDays?: number; allowScrollFollowUp?: boolean; now?: Date } = {},
): Promise<AmbientEligibilityResult> {
  const normalizedUrl = normalizeLinkedinProfileUrl(rawProfileUrl);
  if (!normalizedUrl) {
    return {
      eligible: false,
      reason: "invalid_url",
      normalizedUrl: null,
      personId: null,
      attentionTier: null,
      lastSyncedAt: null,
    };
  }

  const person = await lookupKnownPerson(sql, normalizedUrl);
  if (!person) {
    return {
      eligible: false,
      reason: "unknown",
      normalizedUrl,
      personId: null,
      attentionTier: null,
      lastSyncedAt: null,
    };
  }

  const tier: "stamped" | "dormant" = person.attentionTier === "dormant" ? "dormant" : "stamped";
  if (person.archivedAt !== null) {
    return {
      eligible: false,
      reason: "archived",
      normalizedUrl,
      personId: person.id,
      attentionTier: tier,
      lastSyncedAt: person.lastProfileSyncAt ? new Date(person.lastProfileSyncAt).toISOString() : null,
    };
  }

  const now = options.now ?? new Date();
  const cooldownMs = (options.cooldownDays ?? DEFAULT_AMBIENT_COOLDOWN_DAYS) * 24 * 60 * 60 * 1000;
  const lastSyncDate = person.lastProfileSyncAt ? new Date(person.lastProfileSyncAt) : null;

  if (lastSyncDate && !Number.isNaN(lastSyncDate.getTime())) {
    const ageMs = now.getTime() - lastSyncDate.getTime();
    const withinScrollFollowUp =
      Boolean(options.allowScrollFollowUp) && ageMs >= 0 && ageMs <= SCROLL_FOLLOWUP_WINDOW_MS;
    if (ageMs < cooldownMs && !withinScrollFollowUp) {
      return {
        eligible: false,
        reason: "recent",
        normalizedUrl,
        personId: person.id,
        attentionTier: tier,
        lastSyncedAt: lastSyncDate.toISOString(),
      };
    }
  }

  return {
    eligible: true,
    reason: "eligible",
    normalizedUrl,
    personId: person.id,
    attentionTier: tier,
    lastSyncedAt: lastSyncDate ? lastSyncDate.toISOString() : null,
  };
}

async function ensureOrganisation(
  tx: postgres.TransactionSql,
  displayName: string,
  tier: "stamped" | "dormant",
): Promise<string> {
  const slug = slugifyOrganisation(displayName);
  const [existing] = await tx<{ id: string }[]>`
    select id from public.organisation where slug = ${slug} limit 1
  `;
  if (existing) return existing.id;

  const orgId = randomUUID();
  await tx`
    insert into public.object_ref (id, kind, attention_tier)
    values (${orgId}, 'organisation', ${tier})
    on conflict (id) do nothing
  `;
  await tx`
    insert into public.organisation (id, slug, display_name)
    values (${orgId}, ${slug}, ${displayName})
  `;
  return orgId;
}

/**
 * Performs strictly additive, tier-preserving ambient profile enrichment for a known Flaneur person.
 * Stores compressed snapshot + optional specimen portrait, merges newly observed profile sections,
 * and schedules Phase 1 Holistic Person Synthesis without creating synthetic encounters.
 */
export async function applyAmbientProfileEnrichment(
  connection: ReturnType<typeof postgres>,
  input: AmbientEnrichInput,
): Promise<AmbientEnrichOutcome> {
  const now = input.now ?? new Date();
  const check = await checkAmbientEligibility(connection, input.profileUrl, {
    allowScrollFollowUp: input.isScrollFollowUp,
    now,
  });

  if (!check.eligible || !check.personId || !check.normalizedUrl || !check.attentionTier) {
    return {
      status: "skipped",
      reason: check.reason,
      personId: check.personId,
      snapshotId: null,
      attentionTier: check.attentionTier,
      addedRoles: 0,
      addedEducation: 0,
      addedSkills: 0,
      specimenSaved: false,
      synthesisScheduled: false,
      sectionsCovered: [],
    };
  }

  const specimen = extractBilletSpecimen(input.html);
  const parsed = parseAmbientProfileHtml(input.html);
  const htmlBytes = Buffer.from(input.html, "utf8");
  const contentHash = createHash("sha256").update(htmlBytes).digest("hex");
  const contentGzip = gzipSync(htmlBytes);
  const snapshotId = randomUUID();
  const capturedAt = Number.isNaN(Date.parse(input.clientCapturedAt))
    ? now
    : new Date(input.clientCapturedAt);

  return connection.begin("isolation level read committed", async (tx) => {
    await tx`set local statement_timeout = '15s'`;
    await tx`select pg_advisory_xact_lock(hashtextextended(${`ambient-person:${check.personId}`}, 0))`;

    const person = await lookupKnownPerson(tx, check.normalizedUrl!);
    if (!person || person.archivedAt !== null) {
      return {
        status: "skipped" as const,
        reason: "unknown",
        personId: null,
        snapshotId: null,
        attentionTier: null,
        addedRoles: 0,
        addedEducation: 0,
        addedSkills: 0,
        specimenSaved: false,
        synthesisScheduled: false,
        sectionsCovered: [],
      };
    }

    const tier: "stamped" | "dormant" = person.attentionTier === "dormant" ? "dormant" : "stamped";

    // 1. Store immutable compressed profile snapshot (zero synthetic encounter rows!)
    await tx`
      insert into public.snapshot (
        id, person_id, capture_type, source_url, sections_covered,
        content_gzip, content_hash, adapter_id, extension_version, parser_version, captured_at
      ) values (
        ${snapshotId}, ${person.id}, 'profile', ${check.normalizedUrl!}, ${parsed.sectionsCovered},
        ${contentGzip}, ${contentHash}, 'linkedin', ${input.extensionVersion}, ${AMBIENT_PARSER_VERSION}, ${capturedAt}
      )
    `;

    // 2. Persist validated monochrome portrait specimen if present
    let specimenSaved = false;
    if (specimen && specimen.kind === "person") {
      await persistCaptureSpecimen(tx, {
        snapshotId,
        personId: person.id,
        specimen,
      });
      specimenSaved = true;
    }

    // 3. Strictly additive updates on person (never clear or overwrite richer fields, never change attention_tier)
    const nextHeadline =
      parsed.headline && (!person.headline || parsed.headline.length > person.headline.length)
        ? parsed.headline
        : person.headline;
    const nextAbout =
      parsed.about && (!person.about || parsed.about.length > person.about.length)
        ? parsed.about
        : person.about;
    const nextLocation = !person.location && parsed.location ? parsed.location : person.location;

    await tx`
      update public.person
      set headline = ${nextHeadline},
          about = ${nextAbout},
          location = ${nextLocation},
          last_profile_sync_at = ${now}
      where id = ${person.id}
    `;

    if (parsed.headline && parsed.headline !== person.headline) {
      await tx`
        insert into public.headline_history (id, person_id, headline, observed_at)
        values (${randomUUID()}, ${person.id}, ${parsed.headline}, ${now})
      `;
    }

    // 4. Additive Roles (deduped against existing roles — never deletes CSV roles on partial scroll)
    let addedRoles = 0;
    if (parsed.roles.length > 0) {
      const existingRoles = await tx<{ title: string; company: string | null; sortIndex: number }[]>`
        select r.title, o.display_name as company, r.sort_index as "sortIndex"
        from public.role r
        left join public.organisation o on o.id = r.organisation_id
        where r.person_id = ${person.id}
      `;
      const existingKeys = new Set(
        existingRoles.map((r) => `${r.title.trim().toLowerCase()}|${(r.company ?? "").trim().toLowerCase()}`),
      );
      let nextSort = existingRoles.reduce((max, r) => Math.max(max, r.sortIndex + 1), 0);

      for (const roleItem of parsed.roles) {
        const key = `${roleItem.title.toLowerCase()}|${(roleItem.company ?? "").toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        const orgId = roleItem.company ? await ensureOrganisation(tx, roleItem.company, tier) : null;
        await tx`
          insert into public.role (
            id, person_id, organisation_id, title, description, is_current, is_primary, sort_index
          ) values (
            ${randomUUID()}, ${person.id}, ${orgId}, ${roleItem.title}, ${roleItem.description},
            ${roleItem.isCurrent}, ${nextSort === 0}, ${nextSort}
          )
        `;
        nextSort++;
        addedRoles++;
      }
    }

    // 5. Additive Education
    let addedEducation = 0;
    if (parsed.education.length > 0) {
      const existingEdu = await tx<{ school: string; degree: string | null; sortIndex: number }[]>`
        select school, degree, sort_index as "sortIndex"
        from public.education
        where person_id = ${person.id}
      `;
      const existingKeys = new Set(
        existingEdu.map((e) => `${e.school.trim().toLowerCase()}|${(e.degree ?? "").trim().toLowerCase()}`),
      );
      let nextSort = existingEdu.reduce((max, e) => Math.max(max, e.sortIndex + 1), 0);

      for (const eduItem of parsed.education) {
        const key = `${eduItem.school.toLowerCase()}|${(eduItem.degree ?? "").toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        await tx`
          insert into public.education (
            id, person_id, school, degree, field_of_study, sort_index
          ) values (
            ${randomUUID()}, ${person.id}, ${eduItem.school}, ${eduItem.degree},
            ${eduItem.fieldOfStudy}, ${nextSort}
          )
        `;
        nextSort++;
        addedEducation++;
      }
    }

    // 6. Additive Skills
    let addedSkills = 0;
    for (const skillName of parsed.skills) {
      const inserted = await tx<{ id: string }[]>`
        insert into public.skill (id, person_id, name)
        values (${randomUUID()}, ${person.id}, ${skillName})
        on conflict (person_id, name) do nothing
        returning id
      `;
      if (inserted.length > 0) addedSkills++;
    }

    // 7. Schedule Phase 1 Holistic Person Synthesis when new substantive signal arrived
    const gainedSignal =
      addedRoles > 0 ||
      addedEducation > 0 ||
      addedSkills > 0 ||
      nextAbout !== person.about ||
      nextHeadline !== person.headline;

    let synthesisScheduled = false;
    if (gainedSignal) {
      try {
        const scheduled = await schedulePersonSynthesis(tx, person.id);
        synthesisScheduled = Boolean(scheduled);
      } catch {
        synthesisScheduled = false;
      }
    }

    return {
      status: "enriched" as const,
      reason: "enriched",
      personId: person.id,
      snapshotId,
      attentionTier: tier,
      addedRoles,
      addedEducation,
      addedSkills,
      specimenSaved,
      synthesisScheduled,
      sectionsCovered: parsed.sectionsCovered,
    };
  });
}
