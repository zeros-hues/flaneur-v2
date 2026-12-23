import { gunzipSync } from 'node:zlib';
import { parseHTML } from 'linkedom';
import { CAPTURE_V2_HTML_BYTES } from '../capture/v2-limits';
import { hashBytes, mediaFail, type MediaParent, type MediaRegistration } from './contracts';

/** Inert parse of the actual saved bytes. Never fetches image URLs. */
export function verifyMediaSelection(parent: MediaParent, input: MediaRegistration, origins: readonly string[]) {
  if (parent.payloadHash !== input.parentPayloadHash || parent.contentHash !== input.snapshotContentHash)
    mediaFail('media_parent_binding_conflict');
  const source = new URL(parent.sourceUrl);
  if (source.protocol !== 'https:' || !(source.hostname === 'linkedin.com' || source.hostname.endsWith('.linkedin.com')))
    mediaFail('media_source_unsupported', 400);
  if (!origins.includes(new URL(input.selection.resolvedUrl).origin)) mediaFail('media_origin_not_reviewed', 403);
  let html: string;
  try {
    const bytes = gunzipSync(parent.contentGzip, { maxOutputLength: CAPTURE_V2_HTML_BYTES });
    if (hashBytes(bytes) !== parent.contentHash) mediaFail('media_source_hash_mismatch');
    html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch { mediaFail('media_source_invalid', 400); }
  const { document } = parseHTML(`<html><body>${html}</body></html>`);
  // Ignore trailing Le Billet <figure data-flaneur-specimen> siblings appended outside the post root.
  const roots = Array.from(document.body.children).filter((el) => !el.matches("figure[data-flaneur-specimen]"));
  const root = roots[0];
  const selector = '[role="listitem"][componentkey^="update-card-focus"]';
  if (!root || roots.length !== 1 || !root.matches(selector) || root.querySelector(selector))
    mediaFail('media_post_root_unsupported', 400);
  let node: Element | undefined = root;
  for (const index of input.selection.path) node = node?.children[index];
  if (!node || node.tagName !== 'IMG' || node.getAttribute('src') !== input.selection.src || node.hasAttribute('srcset') ||
    node.closest('picture,a,[hidden],[aria-hidden="true"]')) mediaFail('media_selection_unbound', 400);
  // Visibility/currentSrc and acquisition remain extension assertions, not server-verified pixels.
}
