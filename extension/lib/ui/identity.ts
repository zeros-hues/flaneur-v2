// Who and what is being captured, for Le Billet's header & caption only.
// Read-only and best-effort: strips scraped LinkedIn UI clutter like "(7)", "| LinkedIn",
// connection badges, and repost prefixes. Capture HTML serialization never depends on this.

import { findActiveProfileTopcard, isElementVisible } from "../dom-visibility";

export interface Subject {
  name: string;
  headline: string | null;
  /** Short clean subject title for FIG. 01 / FIG. 02 caption. */
  shortTitle?: string | null;
  /** Clean short date (e.g. "OCT 10") or person location (e.g. "PARIS"). */
  metaDetail?: string | null;
}

const DEGREE = /^· (1st|2nd|3rd\+?)$/;
const PRONOUNS = /^[A-Za-z]+\/[A-Za-z]+(\/[A-Za-z]+)?$/;

const text = (el: Element | null | undefined): string | null => {
  const t = el?.textContent?.replace(/\s+/g, " ").trim();
  return t ? t : null;
};

export function sanitizeBilletLabel(raw: string, maxChars = 34): string {
  const cleaned = raw
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
    .replace(/\s+(?:reposted\s+this|shared\s+this|commented\s+on\s+this|liked\s+this)\b.*$/i, "")
    .replace(/\b(?:he\/him|she\/her|they\/them|he\/they|she\/they)\b/gi, "")
    .replace(/\b(?:1st|2nd|3rd\+?)\b/gi, "")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const space = slice.lastIndexOf(" ");
  return (space > maxChars * 0.55 ? slice.slice(0, space) : slice).trimEnd();
}

function formatTodayShort(): string {
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const d = new Date();
  return `${months[d.getMonth()] ?? "DEC"} ${d.getDate()}`;
}

/** The profile's active visible top card: name, headline, and city/location when present. */
export function profileSubject(root: Document | Element = document): Subject | null {
  const card = findActiveProfileTopcard(root);
  const doc = "title" in root ? (root as Document) : root.ownerDocument ?? document;
  const heading = card
    ? Array.from(card.querySelectorAll("h1, h2")).find((el) => isElementVisible(el) && Boolean(text(el)))
    : null;
  const titleFallback = sanitizeBilletLabel(doc.title ?? "", 36);
  const rawName = text(heading) ?? (titleFallback && titleFallback.toLowerCase() !== "linkedin" ? titleFallback : null);
  if (!rawName) return null;

  const name = sanitizeBilletLabel(rawName, 36);
  let headline: string | null = null;
  let city: string | null = null;

  if (card && heading) {
    const ordered = Array.from(card.querySelectorAll("h1, h2, p, span.text-body-small, div.text-body-medium")).filter(
      (el) => isElementVisible(el),
    );
    const after = ordered.slice(ordered.indexOf(heading) + 1).map(text);
    let lastDegree = -1;
    after.slice(0, 6).forEach((t, i) => {
      if (t !== null && DEGREE.test(t)) lastDegree = i;
    });
    headline =
      (lastDegree >= 0 ? after.slice(lastDegree + 1) : after).find(
        (t) => t !== null && !t.startsWith("·") && !PRONOUNS.test(t) && t !== rawName,
      ) ?? null;

    // Best-effort city/location extraction (e.g. "Paris, Île-de-France, France" -> "PARIS")
    const locEl = card.querySelector(".text-body-small.inline.t-black--light.break-words");
    const rawLoc = isElementVisible(locEl) ? text(locEl) : null;
    city = rawLoc ? sanitizeBilletLabel(rawLoc.split(",")[0] ?? rawLoc, 22) : null;
  }

  return {
    name,
    headline: headline ? sanitizeBilletLabel(headline, 72) : null,
    shortTitle: name,
    metaDetail: city || formatTodayShort(),
  };
}

/** A post's author, short subject title, and date for Le Billet. */
export function postSubject(container: Element): Subject | null {
  const label = container
    .querySelector('button[aria-label^="Open control menu for post by "]')
    ?.getAttribute("aria-label");
  const rawName = label?.replace("Open control menu for post by ", "").trim();
  const actorTitle = text(
    container.querySelector(".update-components-actor__title span[aria-hidden='true'], .feed-shared-actor__name"),
  );
  const name = sanitizeBilletLabel(rawName || actorTitle || "", 28);
  if (!name) return null;

  const anchor = Array.from(container.querySelectorAll("a [aria-label]"))
    .find((el) => el.getAttribute("aria-label")?.startsWith(rawName ?? name))
    ?.closest("a");

  let headline: string | null = null;
  if (anchor) {
    const ordered = Array.from(container.querySelectorAll("a, p"));
    const next = ordered
      .slice(ordered.indexOf(anchor) + 1)
      .filter((el) => el.tagName === "P" && !anchor.contains(el))
      .map(text)
      .find((t) => t !== null && !t.startsWith("•") && t !== name);
    headline = next && !/followers$/.test(next) ? sanitizeBilletLabel(next, 64) : null;
  }

  // Extract a crisp short post title from the post body text for FIG. 01 caption
  const bodyEl = container.querySelector(
    ".update-components-text, .feed-shared-update-v2__description, [data-test-id='main-feed-activity-card__commentary']",
  );
  const rawBody = text(bodyEl);
  const firstClause = rawBody
    ? rawBody.split(/[.!?\n]+/)[0]?.trim() ?? rawBody
    : headline ?? name;
  const shortTitle = sanitizeBilletLabel(firstClause, 28) || name;

  return {
    name,
    headline,
    shortTitle,
    metaDetail: formatTodayShort(),
  };
}
