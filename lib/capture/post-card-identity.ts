import { parseDocument } from '../parsers/dom';
import { POST_CARD } from './linkedin-post-id';
import { postCardWitness } from './post-card-witness';

/** Read captured card identifiers only. Does not alter source or normalized text.
 * Multiple selected cards and contradictory outer permalinks remain ambiguous.
 */
export function capturedPostIdentity(html: string) {
  if (Buffer.byteLength(html, 'utf8') > 10_000_000) return { urns: [], ambiguous: true,primaryUrn:null,selectionBasis:'card_witnesses' as const };
  const document = parseDocument(html), cards = Array.from(document.querySelectorAll(POST_CARD));
  if (cards.length !== 1) return { urns: [], ambiguous: cards.length > 1,primaryUrn:null,selectionBasis:'card_witnesses' as const };
  return postCardWitness(cards[0]!);
}
