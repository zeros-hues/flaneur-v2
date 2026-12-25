// Pure LinkedIn profile HTML parser for Opt-In Ambient Enrichment.
// Extracts non-destructive structured fields (headline, location, about, roles, education, skills)
// from both modern LinkedIn SPA markup and classic `.pv-top-card` / `#experience` / `#education` DOM.

import { parseDocument, type El } from "../parsers/dom";

export interface AmbientParsedRole {
  title: string;
  company: string | null;
  description: string | null;
  isCurrent: boolean;
}

export interface AmbientParsedEducation {
  school: string;
  degree: string | null;
  fieldOfStudy: string | null;
}

export interface AmbientParsedProfile {
  headline: string | null;
  location: string | null;
  about: string | null;
  roles: AmbientParsedRole[];
  education: AmbientParsedEducation[];
  skills: string[];
  sectionsCovered: string[];
}

function cleanText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function visibleText(el: El | null | undefined): string {
  if (!el) return "";
  // Prefer LinkedIn's aria-hidden="true" visual text spans so visually-hidden duplicate spans don't double text
  const hiddenVisual = el.querySelector('span[aria-hidden="true"]');
  if (hiddenVisual) {
    const t = cleanText(hiddenVisual.textContent);
    if (t) return t;
  }
  return cleanText(el.textContent);
}

function findSectionByHeading(doc: ReturnType<typeof parseDocument>, pattern: RegExp): El | null {
  const sections = Array.from(doc.querySelectorAll("section"));
  for (const section of sections) {
    const anchor = section.querySelector("#experience, #education, #about, #skills");
    if (anchor) {
      const id = anchor.getAttribute("id") ?? "";
      if (pattern.test(id)) return section;
    }
    const heading = section.querySelector("h2, h3");
    const hText = visibleText(heading);
    if (hText && pattern.test(hText)) return section;
  }
  return null;
}

function dedupeStrings(values: string[], limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const cleaned = cleanText(val);
    if (!cleaned || cleaned.length > 140) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= limit) break;
  }
  return out;
}

const DATE_RANGE_RE = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)?\s*\d{4}\s*[-–—]\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)?\s*\d{4}|Present)\b/i;

/**
 * Parses captured LinkedIn profile HTML into structured additive enrichment fields.
 * Safe on partial / unscrolled DOM: returns empty arrays for sections not yet rendered.
 */
export function parseAmbientProfileHtml(html: string): AmbientParsedProfile {
  const doc = parseDocument(html);
  const sectionsCovered: string[] = [];

  // 1. Topcard: headline + location
  const topcard =
    doc.querySelector('[componentkey$="Topcard"], [id$="Topcard"], .pv-top-card') ??
    doc.querySelector("section");

  let headline: string | null = null;
  let location: string | null = null;

  if (topcard) {
    const headlineEl =
      topcard.querySelector(".text-body-medium.break-words") ??
      topcard.querySelector('[data-generated-suggestion-target]') ??
      topcard.querySelector("div.text-body-medium");
    const rawHeadline = cleanText(headlineEl?.textContent);
    if (rawHeadline && rawHeadline.length <= 300) {
      headline = rawHeadline;
    }

    const locEl =
      topcard.querySelector(".text-body-small.inline.t-black--light.break-words") ??
      topcard.querySelector(".pv-text-details__left-panel .text-body-small");
    const rawLoc = cleanText(locEl?.textContent);
    if (rawLoc && rawLoc.length <= 160 && !/connections|followers/i.test(rawLoc)) {
      location = rawLoc;
    }

    // Fallback for modern LinkedIn paragraph-based Topcards
    if (!headline) {
      const heading = topcard.querySelector("h1, h2");
      const nameText = cleanText(heading?.textContent);
      const paragraphs = Array.from(topcard.querySelectorAll("p"))
        .map((p) => cleanText(p.textContent))
        .filter(
          (t) =>
            Boolean(t) &&
            t !== nameText &&
            !/^·\s*(?:1st|2nd|3rd\+?)$/.test(t) &&
            !/connections$|followers$|contact info$/i.test(t),
        );
      if (paragraphs[0] && paragraphs[0].length <= 300) {
        headline = paragraphs[0];
      }
      if (!location && paragraphs[1] && paragraphs[1].length <= 140) {
        location = paragraphs[1];
      }
    }

    if (headline || location) sectionsCovered.push("topcard");
  }

  // 2. About section
  let about: string | null = null;
  const aboutSection = findSectionByHeading(doc, /^about$/i);
  if (aboutSection) {
    const bodyEl =
      aboutSection.querySelector('.inline-show-more-text span[aria-hidden="true"]') ??
      aboutSection.querySelector(".pv-shared-text-with-see-more span[aria-hidden='true']") ??
      aboutSection.querySelector(".inline-show-more-text") ??
      aboutSection.querySelector("p");
    const rawAbout = cleanText(bodyEl?.textContent)
      .replace(/\s*(?:…|\.\.\.)\s*see more$/i, "")
      .trim();
    if (rawAbout.length >= 12) {
      about = rawAbout.slice(0, 6000);
      sectionsCovered.push("about");
    }
  }

  // 3. Experience / Roles
  const roles: AmbientParsedRole[] = [];
  const expSection = findSectionByHeading(doc, /^experience$/i);
  if (expSection) {
    const items = Array.from(
      expSection.querySelectorAll(
        'li.artdeco-list__item, li[class*="pvs-list__paged-list-item"], [componentkey^="entity-collection-item"]',
      ),
    );
    const seenRoleKeys = new Set<string>();
    for (const item of items) {
      const titleEl =
        item.querySelector('.t-bold span[aria-hidden="true"]') ??
        item.querySelector(".t-bold") ??
        item.querySelector("h3") ??
        item.querySelector("p");
      const title = cleanText(titleEl?.textContent);
      if (!title || title.length > 200 || DATE_RANGE_RE.test(title)) continue;

      const secondarySpans = Array.from(
        item.querySelectorAll('.t-14.t-normal span[aria-hidden="true"], p'),
      )
        .map((el) => cleanText(el.textContent))
        .filter((t) => Boolean(t) && t !== title);

      const companyLine = secondarySpans.find(
        (t) => !DATE_RANGE_RE.test(t) && !/^\d+\s+(?:yr|mo)/i.test(t) && t.length <= 180,
      );
      const company = companyLine ? cleanText(companyLine.split(/\s*[·•]\s*/)[0]) || null : null;

      const fullItemText = cleanText(item.textContent);
      const isCurrent = /\bPresent\b/i.test(fullItemText);

      const descEl =
        item.querySelector('.inline-show-more-text span[aria-hidden="true"]') ??
        item.querySelector(".pvs-list__outer-container .t-14.t-normal.t-black span[aria-hidden='true']");
      const rawDesc = cleanText(descEl?.textContent).replace(/\s*(?:…|\.\.\.)\s*see more$/i, "");
      const description =
        rawDesc && rawDesc !== title && rawDesc !== companyLine && rawDesc.length >= 16
          ? rawDesc.slice(0, 2000)
          : null;

      const key = `${title.toLowerCase()}|${(company ?? "").toLowerCase()}`;
      if (seenRoleKeys.has(key)) continue;
      seenRoleKeys.add(key);

      roles.push({ title, company, description, isCurrent });
      if (roles.length >= 25) break;
    }
    if (roles.length > 0) sectionsCovered.push("experience");
  }

  // 4. Education
  const education: AmbientParsedEducation[] = [];
  const eduSection = findSectionByHeading(doc, /^education$/i);
  if (eduSection) {
    const items = Array.from(
      eduSection.querySelectorAll(
        'li.artdeco-list__item, li[class*="pvs-list__paged-list-item"], [componentkey^="entity-collection-item"]',
      ),
    );
    const seenEduKeys = new Set<string>();
    for (const item of items) {
      const schoolEl =
        item.querySelector('.t-bold span[aria-hidden="true"]') ??
        item.querySelector(".t-bold") ??
        item.querySelector("h3") ??
        item.querySelector("p");
      const school = cleanText(schoolEl?.textContent);
      if (!school || school.length > 200 || DATE_RANGE_RE.test(school)) continue;

      const subLines = Array.from(
        item.querySelectorAll('.t-14.t-normal span[aria-hidden="true"], p'),
      )
        .map((el) => cleanText(el.textContent))
        .filter((t) => Boolean(t) && t !== school && !DATE_RANGE_RE.test(t));

      const degreeLine = subLines[0] ?? null;
      let degree: string | null = null;
      let fieldOfStudy: string | null = null;
      if (degreeLine) {
        const commaIdx = degreeLine.indexOf(",");
        if (commaIdx > 0) {
          degree = cleanText(degreeLine.slice(0, commaIdx)) || null;
          fieldOfStudy = cleanText(degreeLine.slice(commaIdx + 1)) || null;
        } else {
          degree = degreeLine.slice(0, 160);
        }
      }

      const key = `${school.toLowerCase()}|${(degree ?? "").toLowerCase()}`;
      if (seenEduKeys.has(key)) continue;
      seenEduKeys.add(key);

      education.push({ school, degree, fieldOfStudy });
      if (education.length >= 15) break;
    }
    if (education.length > 0) sectionsCovered.push("education");
  }

  // 5. Skills
  let skills: string[] = [];
  const skillsSection = findSectionByHeading(doc, /^skills$/i);
  if (skillsSection) {
    const rawSkills = Array.from(
      skillsSection.querySelectorAll(
        'li .t-bold span[aria-hidden="true"], li .hoverable-link-text span[aria-hidden="true"], [componentkey^="entity-collection-item"] p:first-child',
      ),
    ).map((el) => cleanText(el.textContent));
    skills = dedupeStrings(
      rawSkills.filter((s) => !/show all|endorsement/i.test(s)),
      30,
    );
    if (skills.length > 0) sectionsCovered.push("skills");
  }

  return {
    headline,
    location,
    about,
    roles,
    education,
    skills,
    sectionsCovered,
  };
}
