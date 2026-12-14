// Prepared DOM boundary. Deliberately unconnected to shipping content scripts.
import { serialise } from './serialise';
import { prepareMediaWire } from './media-wire';
import type { CaptureEnvelope } from './capture-v2';

const fail = (): never => { throw new Error('MEDIA_SELECTION_UNSUPPORTED'); };
const post = '[role="listitem"][componentkey^="update-card-focus"]';
function pathTo(root: Element, node: Element): number[] {
  const path: number[] = [];
  while (node !== root) {
    const parent = node.parentElement;
    if (!parent) return fail();
    path.unshift(Array.from(parent.children).indexOf(node)); node = parent;
  }
  return path;
}
function at(root: Element, path: number[]): Element | undefined {
  let node: Element | undefined = root;
  for (const index of path) node = node?.children[index];
  return node;
}
/** Must run synchronously from the selected IMG's trusted click handler. This is
 * a point-visibility check, not proof of complete image visibility or human intent.
 * Origin policy and parent metadata must come from the extension's trusted caller.
 */
export function freezeSelectedPost(root: Element, image: HTMLImageElement, parent: CaptureEnvelope,
  event: MouseEvent, reviewedOrigins: readonly string[]) {
  if (!(event instanceof MouseEvent) || !event.isTrusted || event.type !== 'click' || event.button !== 0 ||
    event.target !== image || !event.composedPath().includes(image) || !image.isConnected || !root.isConnected ||
    image.ownerDocument !== document || !root.contains(image) || !root.matches(post) || root.querySelector(post) ||
    document.elementFromPoint(event.clientX, event.clientY) !== image) return fail();
  if (image.tagName !== 'IMG' || image.closest('a,picture,[hidden],[aria-hidden="true"]') || image.hasAttribute('srcset') ||
    !image.complete || !image.naturalWidth || !image.naturalHeight || !image.getClientRects().length) return fail();
  for (let node: Element | null = image; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return fail();
  }
  const src = image.getAttribute('src');
  if (!src || src !== image.currentSrc) return fail();
  const html = serialise(root), clone = root.cloneNode(true) as Element;
  const selected = at(clone, pathTo(root, image));
  const marker = 'data-flaneur-media-selection';
  if (!selected || clone.hasAttribute(marker) || clone.querySelector(`[${marker}]`)) return fail();
  selected.setAttribute(marker, 'selected');
  const doc = new DOMParser().parseFromString(serialise(clone), 'text/html');
  const cleaned = doc.body.firstElementChild, matches = cleaned?.querySelectorAll(`[${marker}]`);
  if (doc.body.children.length !== 1 || !cleaned || matches?.length !== 1) return fail();
  const bound = matches[0]; if (!bound || bound.tagName !== 'IMG' || bound.getAttribute('src') !== src) return fail();
  const path = pathTo(cleaned, bound); bound.removeAttribute(marker);
  if (cleaned.outerHTML !== html) return fail();
  // Copy all inputs before the first async digest; later DOM/owner-note changes
  // cannot silently replace this epoch. No caller-supplied media fields enter V2.
  return prepareMediaWire({ ...parent, html }, { version: 1, path, src, resolvedUrl: src },
    crypto.randomUUID(), new Date().toISOString(), [...reviewedOrigins]);
}
