import { parseDocument, type El } from "../parsers/dom";
import { locateUniqueQuote } from "./normalize";
import type { Representation } from "./representation";
import { migrationId } from "../migration/identity";
import { fieldExtractorVersion, PROFILE_NORMALIZER_VERSION, GROUPED_PROFILE_NORMALIZER_VERSION } from "../processing/parse-input";
import { profileRoleLocator } from './profile-role-locator';
import { groupedRoleRows } from './grouped-role-rows';

export interface ExtractedField {
  observationId: string; evidenceId: string; subjectId: string;
  field: "school" | "role" | "organization"; value: string;
  start: number; end: number; quote: string; originKey: string;
}

/** A company link may wrap a whole single-role header, rather than just its company label. */
function linkedExperienceTitle(item: El, title: El, link: El) {
  if (!item.contains(link) || title.closest('figure, article, aside, [role="dialog"]')) return false;
  const paragraphs = Array.from(link.querySelectorAll("p"));
  if (paragraphs.length < 3 || paragraphs[0] !== title || paragraphs.some(p =>
    p.closest('[componentkey^="entity-collection-item"]') !== item)) return false;
  const text = (element: El) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
  const organization = text(paragraphs[1]!);
  // Require the observed title / company / period header. A company-only link,
  // grouped heading or arbitrary multi-paragraph project is insufficient.
  const month = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
  const period = new RegExp(`^${month} \\d{4}\\s*[-–—]\\s*(?:${month} \\d{4}|Present)(?:$|\\s|·)`);
  return !!organization && organization !== text(title) && period.test(text(paragraphs[2]!));
}
/** Conservative new extraction; no legacy role/classification output is treated as ground truth. */
export function extractProfileFields(html: string, source: Representation, subjectId: string, inputFingerprint: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(subjectId))
    throw new Error("INVALID_FIELD_SUBJECT");
  const document = parseDocument(html);
  const roots = Array.from(document.querySelectorAll('section[aria-label="Primary content"]'));
  if (roots.length !== 1) throw new Error("AMBIGUOUS_OR_MISSING_CAPTURE_ROOT");
  const root = roots[0]!;
  const grouped = source.normalizerVersion === `${GROUPED_PROFILE_NORMALIZER_VERSION}:profile_page`;
  const locateRole = grouped || source.normalizerVersion === `${PROFILE_NORMALIZER_VERSION}:profile_page` ? profileRoleLocator(html, source) : null;
  const fields: ExtractedField[] = [];
  const omitted: { field: string; code: "AMBIGUOUS_OR_MISSING_FIELD_QUOTE" | "AMBIGUOUS_FIELD_ELEMENT" }[] = [];
  const values = new Set<string>();
  function add(field: ExtractedField["field"], element: El | null, row?: El) {
    if (!element || element.querySelector("script, style, template, [hidden], [aria-hidden='true']") ||
        element.closest('[hidden], [inert], [aria-hidden="true"]')) return;
    if (field !== "role" && element.querySelectorAll("p").length > 1) {
      omitted.push({ field, code: "AMBIGUOUS_FIELD_ELEMENT" }); return;
    }
    const value = (element.textContent ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!value || value.length > 1000 || (!locateRole && values.has(`${field}:${value}`))) return;
    if (!locateRole) values.add(`${field}:${value}`);
    let locator;
    try {
      locator = field === 'role' && row && locateRole ? locateRole(row, element, value) : locateUniqueQuote(source.text, value);
    } catch { omitted.push({ field, code: "AMBIGUOUS_OR_MISSING_FIELD_QUOTE" }); return; }
    const positionKey = `${field}:${locator.start}:${locator.end}`;
    if (locateRole && values.has(positionKey)) return;
    if (locateRole) values.add(positionKey);
    const originKey = `capture-field:${JSON.stringify([source.snapshotId, source.normalizerVersion,
      fieldExtractorVersion(source.normalizerVersion), inputFingerprint, subjectId.toLowerCase(), field, locator.start, locator.end])}`;
    fields.push({ observationId: migrationId(`${originKey}:observation`), evidenceId: migrationId(`${originKey}:evidence`),
      subjectId: subjectId.toLowerCase(), field, value, ...locator, originKey });
  }
  // Only explicit school links inside the education section, never the topcard or recommendations.
  for (const section of Array.from(root.querySelectorAll('[componentkey$="EducationTopLevelSection"], [data-testid^="profile_EducationTopLevelSection_"]'))) {
    for (const link of Array.from(section.querySelectorAll('a[href*="/school/"]'))) add("school", link);
  }
  // Grouped child titles require explicit v3 opt-in; older captures retain their behavior.
  for (const section of Array.from(root.querySelectorAll('[componentkey$="ExperienceTopLevelSection"], [componentkey$="ExperienceDetailsSection"]'))) {
    for (const item of Array.from(section.querySelectorAll('[componentkey^="entity-collection-item"]'))) {
      if (grouped && item.parentElement?.closest('[componentkey^="entity-collection-item"]')) continue;
      if (item.querySelector("ul")) {
        if (grouped) for (const child of groupedRoleRows(item)) add('role', child.title, child.row);
        continue;
      }
      const title = item.querySelector("p");
      const companyLink = title?.closest('a[href*="/company/"]');
      if (title && (!companyLink || linkedExperienceTitle(item, title, companyLink))) add("role", title, item);
      add("organization", item.querySelector('a[href*="/company/"]'));
    }
  }
  return { fields, omitted };
}
