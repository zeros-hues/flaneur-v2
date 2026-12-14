import { EMBEDDING_MODEL } from '../enrich/config';
import { EMBEDDING_DIMENSIONS } from '../../db/schema/columns';
import type { SemanticInput } from './capture-semantic';
import { inputFingerprint } from './fingerprint';
import { INDEX_RECEIPT_CONTRACT,indexBinding } from './index-receipt';

export function receiptIndexFingerprint(input:SemanticInput){
  return inputFingerprint({snapshotId:input.snapshotId,representationId:input.representationId,
    parseFingerprint:input.parseFingerprint,textHash:input.textHash,notes:input.notes},
    {prompt:`${INDEX_RECEIPT_CONTRACT}:index`,model:EMBEDDING_MODEL});
}
export function receiptBindingFromInput(input:SemanticInput){
  return indexBinding({...input,targetId:input.artifactId,indexFingerprint:receiptIndexFingerprint(input),
    model:EMBEDDING_MODEL,dimensions:EMBEDDING_DIMENSIONS});
}
