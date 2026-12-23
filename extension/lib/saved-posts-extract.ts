// Pure DOM extractor for LinkedIn's Saved Posts list (https://www.linkedin.com/my-items/saved-posts/).
// Emits objects conforming 1:1 to Flaneur's savedPostImportItemSchema (`lib/import/saved-posts.ts`).

export interface ExtractedSavedPostItem {
  urn: string | null;
  sourceUrl: string;
  authorName: string | null;
  authorProfileUrl: string | null;
  authorHeadline: string | null;
  bodyText: string;
  publishedAt: string | null;
  postType: string | null;
  hashtags: string[];
}

const POST_URN_RE = /urn:li:(?:activity|ugcPost|share):\d+/;
const POST_PERMALINK_ID_RE = /(?:activity|ugcPost|share)-(\d{10,24})/;
const HASHTAG_RE = /(?:^|[\s(])#([A-Za-z0-9_]{2,60})/g;

export function isSavedPostsRoute(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return false;
    return /^\/my-items\/saved-posts(?:\/|$)/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function cleanText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.replace(/\s+/g, " ").trim();
}

function cleanAuthorName(raw: string | null | undefined): string | null {
  const text = cleanText(raw)
    .replace(/^\(\d+\)\s+/, "")
    .replace(/\s*View\s+.+?['’]s\s+profile$/i, "")
    .replace(/\s*[•·]\s*(?:1st|2nd|3rd\+?|Following|You).*$/i, "")
    .trim();
  return text || null;
}

function normalizeUrl(rawHref: string | null | undefined, baseUrl: string): string | null {
  const trimmed = rawHref?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed, baseUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function extractUrnFromString(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const direct = POST_URN_RE.exec(raw);
  if (direct) return direct[0];
  const decoded = (() => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  })();
  const afterDecode = POST_URN_RE.exec(decoded);
  if (afterDecode) return afterDecode[0];
  const permalink = POST_PERMALINK_ID_RE.exec(decoded);
  if (permalink?.[1]) {
    const prefix = decoded.includes("ugcPost-")
      ? "ugcPost"
      : decoded.includes("share-")
        ? "share"
        : "activity";
    return `urn:li:${prefix}:${permalink[1]}`;
  }
  return null;
}

function extractHashtags(text: string): string[] {
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  HASHTAG_RE.lastIndex = 0;
  while ((match = HASHTAG_RE.exec(text)) !== null) {
    const tag = match[1]?.toLowerCase();
    if (tag) seen.add(tag);
    if (seen.size >= 30) break;
  }
  return [...seen];
}

function canonicalDedupeKey(item: ExtractedSavedPostItem): string {
  return item.urn ? `urn:${item.urn}` : `url:${item.sourceUrl.toLowerCase()}`;
}

/**
 * Extracts and deduplicates Saved Post cards from a LinkedIn `/my-items/saved-posts/` DOM root.
 * Works identically in browser DOM and linkedom for deterministic unit tests.
 */
export function extractSavedPostCards(
  root: ParentNode,
  baseUrl = "https://www.linkedin.com/my-items/saved-posts/",
): ExtractedSavedPostItem[] {
  const cardSelector = [
    "li.reusable-search__result-container",
    ".entity-result",
    "[data-chameleon-result-urn]",
    "article[data-urn]",
    "div[data-urn^='urn:li:']",
  ].join(", ");

  const rawCards = Array.from(root.querySelectorAll(cardSelector));
  // Keep outermost matching cards so nested [data-chameleon-result-urn] inside li doesn't double-parse
  const cards = rawCards.filter((el) => {
    let parent = el.parentElement;
    while (parent) {
      if (rawCards.includes(parent)) return false;
      parent = parent.parentElement;
    }
    return true;
  });

  const results: ExtractedSavedPostItem[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    const attrUrn =
      extractUrnFromString(card.getAttribute("data-chameleon-result-urn")) ??
      extractUrnFromString(card.getAttribute("data-urn")) ??
      extractUrnFromString(card.querySelector("[data-chameleon-result-urn]")?.getAttribute("data-chameleon-result-urn")) ??
      extractUrnFromString(card.querySelector("[data-urn]")?.getAttribute("data-urn"));

    const anchors = Array.from(card.querySelectorAll("a[href]"));
    let postHref: string | null = null;
    let hrefUrn: string | null = null;
    let authorProfileUrl: string | null = null;

    for (const a of anchors) {
      const href = a.getAttribute("href");
      if (!href) continue;
      const full = normalizeUrl(href, baseUrl);
      if (!full) continue;

      if (!authorProfileUrl && /linkedin\.com\/in\/[^/?#]+/i.test(full)) {
        authorProfileUrl = full.endsWith("/") ? full : `${full}/`;
      }

      const candidateUrn = extractUrnFromString(href);
      if (candidateUrn) {
        hrefUrn = candidateUrn;
        postHref = `https://www.linkedin.com/feed/update/${candidateUrn}/`;
      } else if (!postHref && /\/(?:feed\/update|posts|pulse)\//i.test(full)) {
        postHref = full;
      }
    }

    const urn = attrUrn ?? hrefUrn;
    const sourceUrl = urn ? `https://www.linkedin.com/feed/update/${urn}/` : postHref;
    if (!sourceUrl) continue;

    // Author name & headline
    const authorEl =
      card.querySelector(".entity-result__title-text a span[aria-hidden='true']") ??
      card.querySelector(".entity-result__title-text a") ??
      card.querySelector(".update-components-actor__name span[aria-hidden='true']") ??
      card.querySelector("a[href*='/in/'] span[aria-hidden='true']") ??
      card.querySelector("a[href*='/in/']");
    const authorName = cleanAuthorName(authorEl?.textContent);

    const headlineEl =
      card.querySelector(".entity-result__primary-subtitle") ??
      card.querySelector(".update-components-actor__description") ??
      card.querySelector(".t-14.t-normal.t-black--light");
    const authorHeadline = cleanText(headlineEl?.textContent) || null;

    // Saved post body / summary
    const bodyEl =
      card.querySelector(".entity-result__content-summary") ??
      card.querySelector(".entity-result__summary") ??
      card.querySelector(".update-components-text") ??
      card.querySelector(".feed-shared-update-v2__description") ??
      card.querySelector("p");
    const bodyText = cleanText(bodyEl?.textContent)
      .replace(/\s*(?:…|\.\.\.)\s*see more$/i, "")
      .trim()
      .slice(0, 39_000);

    if (!bodyText) continue;

    const timeEl = card.querySelector("time[datetime]");
    const publishedAt = timeEl?.getAttribute("datetime")?.trim() || null;

    const item: ExtractedSavedPostItem = {
      urn,
      sourceUrl,
      authorName,
      authorProfileUrl,
      authorHeadline,
      bodyText,
      publishedAt,
      postType: urn ? "saved_post" : "saved_article",
      hashtags: extractHashtags(bodyText),
    };

    const key = canonicalDedupeKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(item);
  }

  return results;
}

/** Merges newly extracted items into an existing deduplicated map without overwriting richer entries. */
export function mergeSavedPostItems(
  existing: ExtractedSavedPostItem[],
  incoming: ExtractedSavedPostItem[],
): { items: ExtractedSavedPostItem[]; addedCount: number } {
  const byKey = new Map<string, ExtractedSavedPostItem>();
  for (const item of existing) {
    byKey.set(canonicalDedupeKey(item), item);
  }
  let addedCount = 0;
  for (const item of incoming) {
    const key = canonicalDedupeKey(item);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
      addedCount++;
    } else if (item.bodyText.length > prev.bodyText.length) {
      byKey.set(key, item);
    }
  }
  return { items: [...byKey.values()], addedCount };
}
