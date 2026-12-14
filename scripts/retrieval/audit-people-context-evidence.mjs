import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';

// Frozen evidence audit only: no environment, SQL, network or provider access.
const args=process.argv.slice(2);
assert.ok(args.length===0 || (args.length===2 && args[0]==='--evidence-cache'),'Unsupported audit option');
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const fixture=await load('docs/phase4/fixtures/resurface-positive-controls-v1.json');
const context=fixture.controls.find(c=>c.id==='C1R');assert.ok(context);
const labels=new Map();
for(const revision of [3,4]){
 const overlay=await load(`docs/phase4/fixtures/resurface-control-judgments-v${revision}.json`);
 for(const item of overlay.additions){
  assert.equal(item.contextId,context.id);assert.ok(!labels.has(item.id));labels.set(item.id,item.label);
 }
}
assert.equal(labels.size,5);
const cached=args.length?await load(args[1]):null;
const built=await build({stdin:{contents:"export {computeResurfaceScore} from './lib/retrieval/scoring'; export {SCORING_CONFIG} from './lib/retrieval/scoring-config';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const {computeResurfaceScore,SCORING_CONFIG}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const lowerGate={...SCORING_CONFIG,floors:{...SCORING_CONFIG.floors,weakSemanticFloor:.60}};
const results=[];
for(const [id,label] of labels){
 const row=context.candidates.find(c=>c.id===id);assert.ok(row);
 assert.equal(row.lexicalCoverage,0);assert.equal(row.conceptScore,0);assert.equal(row.hasUser,true);
 const candidate=cached?cached.output.candidates.find(c=>c.id===id):
  {id,evidence:[{id:`audit-note:${id}`,objectId:id,text:'generic note',layer:'user',verified:true}],semanticScore:row.semanticScore};
 assert.ok(candidate);
 if(cached){
  assert.equal(candidate.semanticScore,row.semanticScore);
  assert.equal(candidate.facts.length,0);
  assert.ok(candidate.evidence.length>0);
  assert.ok(candidate.evidence.every(e=>e.id.startsWith('legacy-note:') && e.layer==='user' && !e.filterOnly));
 }
 const baseline=computeResurfaceScore({candidate,terms:context.terms});
 const proposal=computeResurfaceScore({candidate,terms:context.terms,config:lowerGate});
 assert.ok(Math.abs(baseline.compositeScore-row.baselineComposite)<1e-9);
 assert.equal(baseline.lexicalComponent,0);assert.equal(baseline.conceptComponent,0);
 assert.equal(baseline.userSalienceComponent,.15);
 assert.equal(baseline.qualifies,false);assert.equal(proposal.qualifies,true);
 results.push({id,name:row.name,label,semanticScore:row.semanticScore,composite:baseline.compositeScore,
  baselineQualifies:baseline.qualifies,gate060Qualifies:proposal.qualifies,
  ...(cached?{evidenceCount:candidate.evidence.length,legacyNotesOnly:true,structuredFactCount:0}:{})});
}
results.sort((a,b)=>b.composite-a.composite);
console.log(JSON.stringify({contextId:context.id,scope:'Historical frozen C1R diagnostic, not a current database inspection',
 cachedEvidenceVerified:!!cached,syntheticNotesUsed:!cached,providerCalls:false,databaseAccess:false,
 conclusion:'All five share zero lexical/concept signals and the same note-presence boost; ranking differences come only from profile similarity. No role-sensitive evidence is established by these features.',results},null,2));
