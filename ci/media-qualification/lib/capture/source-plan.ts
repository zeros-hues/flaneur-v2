import { createHash } from "node:crypto";
import type { CaptureV2 } from "./v2-contract";
import { postPermalinkUrn } from './linkedin-post-id';
import { capturedPostIdentity } from './post-card-identity';

export const SOURCE_RESOLUTION_VERSION="capture-source-v1";
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const postUrn=(value:string|null)=>value&&/^urn:li:(activity|ugcPost|share):\d+$/.test(value)?value:null;
export interface CaptureSourcePlan {
 adapterId:"linkedin"|"web";type:"profile_page"|"social_post"|"article";sourceUrl:string;identityKind:string;externalKey:string;migrationKey:string;
 basis:"exact_web_url"|"exact_profile_url"|"post_urn"|"snapshot_only"|"unresolved";reason:string|null;
 postIdentity?:{version:'linkedin-card-scope-v1';selectedUrn:string;selectionBasis:'owned_share_permalink';witnessUrns:string[]};
}
/** This identifies a recorded source document, never its owner/author or a Person. */
export function captureSourcePlan(body:CaptureV2,snapshotId:string):CaptureSourcePlan {
 const url=new URL(body.sourceUrl);
 let sourceUrl=body.sourceUrl,identityKind="artifact_snapshot_v1",externalKey=snapshotId,basis:CaptureSourcePlan["basis"]="snapshot_only",reason:string|null="stable_source_unavailable";
 let postIdentity:CaptureSourcePlan['postIdentity'];
 if(body.adapterId==="web"&&body.kind==="article"){
  identityKind="artifact_web_url_sha256_v1";externalKey=hash(body.sourceUrl);basis="exact_web_url";reason=null;
 }else if(body.kind==="profile_page"&&/^\/in\/[^/]+(?:\/|$)/.test(url.pathname)){
  // Hash keeps long exact URLs within PostgreSQL's index-key bound; canonical_url retains the full value.
  identityKind="artifact_profile_url_sha256_v1";externalKey=hash(body.sourceUrl);basis="exact_profile_url";reason=null;
 }else if(body.kind==="social_post"){
  // Unidentified/conflicting posts keep their Snapshot and Encounter, but do not
  // register an Artifact under a volatile Snapshot UUID.
  identityKind='unresolved_post';externalKey='';basis='unresolved';
  const supplied=postUrn(body.urn),urlMatch=/^\/feed\/update\/(urn:li:(?:activity|ugcPost|share):\d+)\/?$/.exec(url.pathname);
  const card=capturedPostIdentity(body.html),fromCard=card.primaryUrn??(card.urns.length===1?card.urns[0]!:null);
  const permalink=postPermalinkUrn(body.sourceUrl);
  // Preserve existing feed-URN behavior. New /posts/ fallback requires a
  // matching identity witness in the selected card, never just location.href.
  const fromUrl=urlMatch?.[1]??(permalink&&fromCard===permalink?permalink:null);
  if(body.urn!==null&&!supplied)reason="unsupported_post_identifier";
  else if(card.ambiguous||(supplied&&fromUrl&&supplied!==fromUrl)||
    (fromCard&&supplied&&fromCard!==supplied)||(fromCard&&permalink&&fromCard!==permalink))reason="conflicting_post_identifiers";
  else if(supplied||fromUrl||fromCard){
   const urn=supplied??fromUrl??fromCard!;sourceUrl=`https://www.linkedin.com/feed/update/${urn}/`;
   identityKind="artifact_post_urn_sha256_v1";externalKey=hash(urn);basis="post_urn";reason=null;
   if(card.primaryUrn&&card.selectionBasis==='owned_share_permalink')postIdentity={version:'linkedin-card-scope-v1',selectedUrn:urn,selectionBasis:card.selectionBasis,witnessUrns:card.urns};
  }
 }
 return {adapterId:body.adapterId,type:body.kind,sourceUrl,identityKind,externalKey,basis,reason,...(postIdentity?{postIdentity}:{}),
  migrationKey:`${SOURCE_RESOLUTION_VERSION}:${hash(JSON.stringify([body.adapterId,identityKind,externalKey]))}`};
}
