import { COMMENT_TOOLS, decodeCommentPostUrn, postPermalinkUrn } from './linkedin-post-id';

// Browser/server DOM subset: no HTML execution, page globals or network access.
interface CardNode {
  getAttribute(name: string): string | null;
  querySelectorAll(selector: string): ArrayLike<CardNode>;
  parentElement: CardNode | null;
}
const uuidKey=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A share permalink identifies the selected card only when its nearest keyed
 * owner matches the token in that card's update-card-focus key. Quoted links
 * and comment-tools IDs remain evidence, not aliases for the outer activity.
 */
export function postCardWitness(root: CardNode) {
  const urns=new Set<string>(), outer=new Set<string>();
  const key=root.getAttribute('componentkey')??'';
  const token=/^update-card-focus([A-Za-z0-9_-]{16,160})FeedType_[A-Z_]+$/.exec(key)?.[1];
  function owned(node: CardNode) {
    for(let parent=node.parentElement;parent&&parent!==root;parent=parent.parentElement){
      if(parent.getAttribute('role')==='listitem')return false;
      const owner=parent.getAttribute('componentkey');
      if(owner===token)return true;
      // UUID keys identify controls, not source containers. Unknown owning
      // containers are not traversed to borrow an outer scope.
      if(owner&&!uuidKey.test(owner))return false;
    }
    return false;
  }
  for(const node of Array.from(root.querySelectorAll(COMMENT_TOOLS))){
    const encoded=(node.getAttribute('id')??'').split('-replaceableCommentTools')[0]!;
    const urn=decodeCommentPostUrn(encoded);if(urn)urns.add(urn);
  }
  for(const node of Array.from(root.querySelectorAll('a[href]'))){
    const urn=postPermalinkUrn(node.getAttribute('href')!);if(!urn)continue;
    urns.add(urn);
    if(token&&node.getAttribute('aria-label')==='Send'&&owned(node))outer.add(urn);
  }
  return {urns:[...urns],primaryUrn:outer.size===1?[...outer][0]!:null,
    ambiguous:outer.size>1||(outer.size===0&&urns.size>1),
    selectionBasis:outer.size===1?'owned_share_permalink' as const:'card_witnesses' as const};
}
