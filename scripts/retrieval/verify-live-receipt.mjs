import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';

// Entirely offline: cross-check immutable proof, feature flags and ranked lists.
const report=JSON.parse(await readFile('docs/phase4/fixtures/resurface-live-receipt-v1.json','utf8'));
const proof=JSON.parse(await readFile('docs/phase4/fixtures/ray-live-receipt-proof-v1.json','utf8'));
for(const key of ['requestId','snapshotId','artifactId'])assert.equal(report.proof[key],proof[key]);
for(const key of ['runId','representationId','indexFingerprint','vectorDigest'])assert.equal(report.proof[key],proof.receipt[key]);
assert.deepEqual(proof.binding,{verified:true});assert.equal(report.applicationRankingChanged,false);
const built=await build({stdin:{contents:`export {applyDeterministicDiversity} from './lib/retrieval/scoring';export {SCORING_CONFIG} from './lib/retrieval/scoring-config';`,resolveDir:process.cwd()},
 bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
assert.deepEqual(report.config,api.SCORING_CONFIG);
let rows=0;const newlyQualified=[];
for(const context of report.contexts){
 const labels=new Map(context.judgments.map(j=>[j.id,j.label]));
 for(const feature of context.features){
  rows++;assert.equal(feature.verifiedBinding,feature.id===report.proof.artifactId);
  const fallback=!feature.baseline&&feature.eligible&&feature.verifiedBinding&&feature.lexicalComponent===0&&
   feature.semantic>=report.config.floors.minSemanticFloor&&feature.score>=report.config.floors.minQualificationScore;
  assert.equal(feature.strict,feature.baseline||fallback);
  if(fallback)newlyQualified.push({context:context.id,id:feature.id,label:labels.get(feature.id)??'UNRATED',
    returned:context.strict.some(s=>s.id===feature.id),semantic:feature.semantic,score:feature.score});
 }
 for(const variant of ['baseline','strict']){
  const sorted=context.features.filter(f=>f.eligible&&f[variant]).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  const rebuilt=api.applyDeterministicDiversity(sorted.map(f=>({candidate:{id:f.id,authorId:f.authorId??undefined,
    sourceDomain:f.sourceDomain??undefined,evidence:f.hasUser?[{layer:'user'}]:[]},score:f.score})),report.config)
    .map((f,i)=>({id:f.candidate.id,rank:i+1,score:f.score,label:labels.get(f.candidate.id)??'UNRATED'}));
  assert.deepEqual(rebuilt,context[variant]);
  assert.equal(rebuilt.filter(r=>['USEFUL','SOMEWHAT USEFUL'].includes(r.label)).length,context[variant+'Metrics'].knownPositiveTop);
  assert.equal(rebuilt.filter(r=>r.label==='IRRELEVANT').length,context[variant+'Metrics'].irrelevantTop);
 }
}
const negativeAdmissions=newlyQualified.filter(c=>c.label==='IRRELEVANT');
const returnedNegativeAdditions=report.contexts.flatMap(c=>c.added).filter(c=>c.label==='IRRELEVANT');
const lostPositives=report.contexts.flatMap(c=>c.lostPositives);
const negative=negativeAdmissions.find(c=>c.context==='Q9'),wanted=newlyQualified.find(c=>c.context==='Q19');
assert.ok(negative);assert.ok(wanted);
assert.ok(negative.semantic>wanted.semantic&&negative.score>wanted.score,
 'A single semantic/composite cutoff cannot retain this positive while excluding this known negative');
console.log(JSON.stringify({status:'verified_offline',databaseAccess:false,providerCalls:false,
 contexts:report.contexts.length,featureRows:rows,baseline:report.baselineSummary,strict:report.strictSummary,
 newlyQualified,returnedNegativeAdditions:returnedNegativeAdditions.length,lostPositives:lostPositives.length,
 qualificationDecision:negativeAdmissions.length?'NO_GO_KNOWN_NEGATIVE_QUALIFIES':'WITHHELD'},null,2));
