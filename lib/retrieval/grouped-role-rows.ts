import type { El } from '../parsers/dom';

const ownerSelector = '[componentkey^="entity-collection-item"]';
const excluded = '[hidden], [inert], [aria-hidden="true"], figure, article, aside, [role="dialog"]';
const text = (element: El) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
const month = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
const period = new RegExp(`^${month} \\d{4}\\s*[-–—]\\s*(?:${month} \\d{4}|Present)(?:$|\\s|·)`);
function companyKey(link: El | null) {
  try {
    const url = new URL(link?.getAttribute('href') ?? '', 'https://www.linkedin.com');
    if (url.protocol !== 'https:' || url.username || url.password ||
        !['linkedin.com','www.linkedin.com'].includes(url.hostname) || !/^\/company\/[\w-]+\/?$/.test(url.pathname)) return null;
    return url.pathname.replace(/\/$/, '');
  } catch { return null; }
}

/** Only the observed company header / direct role LI pattern; no career facts are inferred. */
export function groupedRoleRows(item: El): { row: El; title: El }[] {
  if (item.closest(excluded)) return [];
  const lists = Array.from(item.querySelectorAll('ul'));
  if (lists.length !== 1) return [];
  const list = lists[0]!;
  const header = item.querySelector('p');
  const headerLink = header?.closest('a');
  const key = companyKey(headerLink ?? null);
  if (!header || !headerLink || !key || !text(header) || list.contains(header) || headerLink.contains(list) ||
      header.closest(excluded) || header.closest(ownerSelector) !== item || list.closest(ownerSelector) !== item ||
      headerLink.querySelector('p') !== header || headerLink.querySelectorAll('p').length < 2) return [];
  const children = Array.from(list.children);
  if (children.length < 2 || children.length > 50) return [];
  const result: { row: El; title: El }[] = [];
  for (const child of children) {
    if (child.tagName !== 'LI' || child.closest(excluded) || child.querySelector(`ul, ol, ${ownerSelector}`) ||
        child.closest(ownerSelector) !== item) return [];
    const title = child.querySelector('p');
    const link = title?.closest('a');
    if (!title || !link || !child.contains(link) || companyKey(link) !== key ||
        title.closest('li') !== child || title.closest(excluded) || !text(title) || period.test(text(title))) return [];
    const paragraphs = Array.from(link.querySelectorAll('p'));
    if (paragraphs[0] !== title || paragraphs.some(p => p.closest('li') !== child) ||
        !paragraphs.slice(1, 3).some(p => !p.closest(excluded) &&
          !p.querySelector('script, style, template, [hidden], [inert], [aria-hidden="true"]') && period.test(text(p)))) return [];
    result.push({ row: child, title });
  }
  return result;
}
