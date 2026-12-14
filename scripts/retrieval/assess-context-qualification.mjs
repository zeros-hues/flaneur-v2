import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';

// Design feasibility only: no database, environment loading, providers or app imports.
const frozen=JSON.parse(await readFile('docs/phase4/fixtures/resurface-live-receipt-v1.json','utf8'));
const proof=JSON.parse(await readFile('docs/phase4/fixtures/ray-live-receipt-proof-v1.json','utf8'));
assert.equal(frozen.proof.snapshotId,proof.snapshotId);assert.equal(frozen.proof.vectorDigest,proof.receipt.vectorDigest);
const ids=['Q9','Q19','C2'];
const contrast=ids.map(id=>{
 const c=frozen.contexts.find(c=>c.id===id);assert.ok(c);
 const feature=c.features.find(f=>f.id===proof.artifactId);assert.ok(feature);
 return {id,question:c.question,ownerJudgment:c.judgments.find(j=>j.id===proof.artifactId)?.label??'UNRATED',
   semantic:feature.semantic,composite:feature.score,lexicalComponent:feature.lexicalComponent,
   hasUser:feature.hasUser,verifiedBinding:feature.verifiedBinding,
   productionQualifies:feature.baseline,rejectedProposalQualifies:feature.strict,
   proposedContextSupport:'UNKNOWN_NOT_ASSESSED'};
});
assert.deepEqual(contrast.map(c=>c.ownerJudgment),['IRRELEVANT','EXPECTED BUT MISSING','SOMEWHAT USEFUL']);
assert.ok(contrast.every(c=>c.lexicalComponent===0&&c.hasUser&&c.verifiedBinding));
const negative=contrast[0],expected=contrast[1];
const dominated=negative.semantic>expected.semantic&&negative.composite>expected.composite;
assert.ok(dominated);
const featureFields=[...new Set(frozen.contexts.flatMap(c=>c.features.flatMap(f=>Object.keys(f))))].sort();
const absent=['taskNeeds','querySpans','evidenceIds','quotes','contributionAssessment'];
assert.ok(absent.every(field=>!featureFields.includes(field)));
const report={version:1,scope:'Offline design feasibility on the immutable real-receipt fixture; no new relevance predictions',
 databaseAccess:false,providerCalls:false,applicationChanges:false,ownerJudgmentsUsedAsRuntimeSignals:false,
 contrast,featureFields,missingDesignInputs:absent,
 scalarLowerBoundCannotSeparateKnownContrast:dominated,
 oldOrphanNoteRelinkAllowed:false,
 designDecision:'PREPARE_CONTEXT_SUPPORT_CONTRACT; NO_CLAIM_OF_RECOVERY',
 next:'Read-only local evidence feasibility audit on existing contrasts before a semantic judge or ranking implementation'};
if(process.argv.length===3&&process.argv[2]==='--write')await writeFile(
 'docs/phase4/fixtures/context-qualification-design-v1.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
else assert.equal(process.argv.length,2,'Only --write is supported');
console.log(JSON.stringify(report,null,2));
