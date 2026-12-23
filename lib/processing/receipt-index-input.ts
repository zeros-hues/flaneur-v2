import { EMBEDDING_MODEL } from '../enrich/config';
import { EMBEDDING_DIMENSIONS } from '../../db/schema/columns';
import type { SemanticInput } from './capture-semantic';
import { inputFingerprint } from './fingerprint';
import { INDEX_RECEIPT_CONTRACT,indexBinding } from './index-receipt';

export function receiptIndexFingerprint(input:SemanticInput){
  const payload = input.significance
    ? {snapshotId:input.snapshotId,representationId:input.representationId,
        parseFingerprint:input.parseFingerprint,textHash:input.textHash,notes:input.notes,
        significanceId:input.significance.id}
    : {snapshotId:input.snapshotId,representationId:input.representationId,
        parseFingerprint:input.parseFingerprint,textHash:input.textHash,notes:input.notes};
  return inputFingerprint(payload,
    {prompt:`${INDEX_RECEIPT_CONTRACT}:index`,model:EMBEDDING_MODEL});
}
export function receiptBindingFromInput(input:SemanticInput){
  return indexBinding({...input,targetId:input.artifactId,indexFingerprint:receiptIndexFingerprint(input),
    significance:input.significance?{coreClaim:input.significance.coreClaim,significance:input.significance.significance}:null,
    model:EMBEDDING_MODEL,dimensions:EMBEDDING_DIMENSIONS});
}
