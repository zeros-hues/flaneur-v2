/** Verified comment-tools envelopes: field 1 activity, field 2 ugcPost.
 * Field-2 IDs were independently corroborated by both affected posts' public
 * ugcPost metadata. Never equate these namespaces or accept other shapes.
 */
export function decodeCommentPostUrn(encoded: string): string | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > 32) return null;
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)); } catch { return null; }
  if ((bytes[0] !== 0x0a && bytes[0] !== 0x12) || bytes[1] !== bytes.length - 2 || bytes[2] !== 0x08) return null;
  let raw = 0n;
  for (let i = 3; i < bytes.length && i < 13; i++) {
    const byte = bytes[i]!;
    raw |= BigInt(byte & 0x7f) << BigInt((i - 3) * 7);
    if ((byte & 0x80) === 0) {
      if (i !== bytes.length - 1 || (i > 3 && byte === 0) || raw > 0xffffffffffffffffn || (raw & 1n)) return null;
      const id = raw >> 1n;
      return id > 0n ? `urn:li:${bytes[0] === 0x0a ? 'activity' : 'ugcPost'}:${id}` : null;
    }
  }
  return null;
}

export const POST_CARD = '[role="listitem"][componentkey^="update-card-focus"]';
export const COMMENT_TOOLS = '[id*="-replaceableCommentTools"]';

/** New URL fallback accepts only namespace-bearing permalinks and known tracking
 * wrappers. Unknown parameters/fragments are not silently discarded.
 */
export function postPermalinkUrn(value: string): string | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['www.linkedin.com', 'linkedin.com'].includes(url.hostname) || url.hash) return null;
  const tracking = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'rcm', 'trk', 'trackingId']);
  if ([...url.searchParams.keys()].some(key => !tracking.has(key))) return null;
  const feed = /^\/feed\/update\/(urn:li:(?:activity|ugcPost|share):[1-9]\d{0,18})\/?$/.exec(url.pathname);
  if (feed) return feed[1]!;
  const slug = /^\/posts\/[A-Za-z0-9_-]+-(activity|ugcPost|share)-([1-9]\d{0,18})-[A-Za-z0-9_-]+\/?$/.exec(url.pathname);
  return slug ? `urn:li:${slug[1]}:${slug[2]}` : null;
}
