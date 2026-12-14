import type { El } from '../parsers/dom';
import { normalizeCapture, locateUniqueQuote } from './normalize';
import { sameRepresentation, type Representation } from './representation';
import { verifiedExcerpt } from './evidence';
import { GROUPED_PROFILE_NORMALIZER_VERSION } from '../processing/parse-input';
import { groupedRoleRows } from './grouped-role-rows';

/** Explicit positions require a unique row anchor AND a unique title inside that row. */
export function profileRoleLocator(html: string, source: Representation) {
  const version = source.normalizerVersion.split(':')[0]!;
  const normalize = (markup: string) => normalizeCapture(source.snapshotId, 'profile_page', markup, version);
  if (!sameRepresentation(source, normalize(html))) throw new Error('PROFILE_REPRESENTATION_MISMATCH');
  return (row: El, title: El, value: string) => {
    const owner = title.closest('[componentkey^="entity-collection-item"]');
    const grouped = version === GROUPED_PROFILE_NORMALIZER_VERSION && owner &&
      groupedRoleRows(owner).some(child => child.row === row && child.title === title);
    if (row.querySelector('ul') || (owner !== row && !grouped))
      throw new Error('AMBIGUOUS_ROLE_ROW');
    const wrap = (element: El) => `<section aria-label="Primary content">${element.outerHTML}</section>`;
    // Never search for the title globally and choose a first/nearest occurrence.
    const rowText = normalize(wrap(row)).text;
    if (normalize(wrap(title)).text !== value) throw new Error('AMBIGUOUS_ROLE_TEXT');
    const anchor = locateUniqueQuote(source.text, rowText);
    const relative = locateUniqueQuote(rowText, value);
    const locator = { start: anchor.start + relative.start, end: anchor.start + relative.end, quote: value };
    if (!verifiedExcerpt(source.text, locator.start, locator.end, value)) throw new Error('INVALID_ROLE_LOCATOR');
    return locator;
  };
}
