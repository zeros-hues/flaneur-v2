// A0 laboratory only. No imports from application entry points, network or providers.
export const bounds = Object.freeze({ bytes: 2_000_000, pixels: 16_000_000 });
const fail = code => { throw new Error(code); };
export async function digest(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
function pathTo(root, node) {
  const path = [];
  while (node !== root) {
    const parent = node.parentElement;
    if (!parent) fail('SELECTION_OUTSIDE_ROOT');
    path.unshift(Array.from(parent.children).indexOf(node)); node = parent;
  }
  return path;
}
function at(root, path) { return path.reduce((node, i) => node?.children[i], root); }
export function resolveSelection(html, descriptor) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.body.firstElementChild;
  const image = at(root, descriptor.path);
  if (doc.body.children.length !== 1 || image?.tagName !== 'IMG' || image.getAttribute('src') !== descriptor.src ||
      image.getAttribute('srcset') || new URL(descriptor.src, descriptor.base).href !== descriptor.url) fail('SELECTION_BINDING_INVALID');
  return image;
}
export async function freezeSelection(root, image, parent, serialise) {
  if (!root.contains(image) || image.tagName !== 'IMG') fail('SELECTION_OUTSIDE_ROOT');
  if (image.closest('a') || image.closest('[hidden], [aria-hidden="true"]') || !image.getClientRects().length ||
      getComputedStyle(image).visibility !== 'visible' || getComputedStyle(image).display === 'none') fail('SELECTION_UNSUPPORTED');
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) fail('IMAGE_NOT_LOADED');
  // Responsive/picture association needs a separate proof. Fail closed in A0.
  if (image.hasAttribute('srcset') || image.closest('picture')) fail('RESPONSIVE_UNSUPPORTED');
  const src = image.getAttribute('src');
  if (!src || new URL(src, image.baseURI).href !== image.currentSrc) fail('SOURCE_CHANGED');
  const clone = root.cloneNode(true), marked = at(clone, pathTo(root, image));
  const marker = 'data-flaneur-a0-selection';
  if (clone.hasAttribute(marker) || clone.querySelector(`[${marker}]`)) fail('MARKER_COLLISION');
  marked.setAttribute(marker, 'selected');
  const doc = new DOMParser().parseFromString(serialise(clone), 'text/html');
  const cleaned = doc.body.firstElementChild, matches = cleaned.querySelectorAll(`[${marker}]`);
  if (matches.length !== 1) fail('SELECTION_REMOVED');
  const selected = matches[0], path = pathTo(cleaned, selected);
  selected.removeAttribute(marker);
  const html = cleaned.outerHTML;
  const descriptor = { path, src, base: image.baseURI, url: image.currentSrc };
  resolveSelection(html, descriptor);
  const envelope = { ...parent, html };
  // Hash/freeze before any later note overlay or live-DOM changes.
  return JSON.parse(JSON.stringify({ envelope, parentHash: await digest(JSON.stringify(envelope)), descriptor,
    selectionHash: await digest(JSON.stringify({ htmlHash: await digest(html), descriptor })) }));
}
export function resourceAllowed(descriptor, origin, candidate) {
  try {
    const url = new URL(candidate), expected = new URL(descriptor.url);
    // Only reserved synthetic fixtures are permitted by this laboratory policy.
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
      url.hostname.endsWith('.invalid') && url.origin === origin && url.href === expected.href;
  } catch { return false; }
}
export async function validateSyntheticBytes(blob) {
  if (blob.size > bounds.bytes || blob.size === 0) fail('IMAGE_BYTE_LIMIT');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!(png && blob.type === 'image/png') && !(jpeg && blob.type === 'image/jpeg')) fail('IMAGE_TYPE_INVALID');
  if (png) {
    // Check complete PNG chunk framing and exclude APNG before browser decode.
    const view = new DataView(bytes.buffer); let offset = 8, ended = false;
    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset), end = offset + 12 + length;
      if (end > bytes.length) fail('IMAGE_CORRUPT');
      const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
      if (['acTL', 'fcTL', 'fdAT'].includes(type)) fail('ANIMATION_UNSUPPORTED');
      if (type === 'IHDR' && (length !== 13 || !view.getUint32(offset + 8) || !view.getUint32(offset + 12) ||
          view.getUint32(offset + 8) * view.getUint32(offset + 12) > bounds.pixels)) fail('IMAGE_PIXEL_LIMIT');
      offset = end;
      if (type === 'IEND') { ended = offset === bytes.length; break; }
    }
    if (!ended) fail('IMAGE_CORRUPT');
  }
  // Browser decoder proves synthetic fixture decodability, not server decoder safety.
  const bitmap = await createImageBitmap(blob).catch(() => fail('IMAGE_DECODE_FAILED'));
  const width = bitmap.width, height = bitmap.height; bitmap.close();
  if (!width || !height || width * height > bounds.pixels) fail('IMAGE_PIXEL_LIMIT');
  return { hash: await digest(bytes), size: bytes.length, mime: blob.type, width, height };
}
export async function openJournal(name) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('intents', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  const transaction = (mode, action) => new Promise((resolve, reject) => {
    const tx = db.transaction('intents', mode); let result, contractError;
    const request = action(tx.objectStore('intents'), error => { contractError = error; tx.abort(); });
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result); tx.onabort = () => reject(contractError ?? tx.error ?? new Error('JOURNAL_ABORT'));
    tx.onerror = () => {}; // abort handler supplies the failure
  });
  return {
    close: () => db.close(),
    get: id => transaction('readonly', store => store.get(id)),
    create: row => transaction('readwrite', store => store.add(row)),
    mutate: (id, change) => transaction('readwrite', (store, abort) => {
      const request = store.get(id);
      request.addEventListener('success', () => {
        try { if (!request.result) fail('INTENT_MISSING'); store.put(change(request.result)); }
        catch (error) { abort(error); }
      });
      return request;
    }),
  };
}
export function acknowledge(row, receipt) {
  if (row.state === 'cancelled') fail('INTENT_CANCELLED');
  if (receipt.intentId !== row.id || receipt.requestId !== row.frozen.envelope.requestId ||
      receipt.snapshotId !== row.snapshotId || receipt.selectionHash !== row.frozen.selectionHash ||
      !row.media || receipt.byteHash !== row.media.hash) fail('ACK_MISMATCH');
  return { ...row, state: 'saved', blob: null };
}
