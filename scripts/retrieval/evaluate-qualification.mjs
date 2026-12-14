import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

// Offline experiment only. No database, environment file, network or providers.
const args=process.argv.slice(2);
const current=args.includes('--current-corpus');
const receiptDiagnostic=args.includes('--index-receipt-diagnostic');
const input=JSON.parse(await readFile(current?'docs/phase4/fixtures/resurface-current-corpus-v2.json':'docs/phase4/fixtures/resurface-qualification-v1.json','utf8'));
assert.equal(input.version,current?2:1);
for(const arg of args.filter(a=>a.startsWith('--')))assert.ok(['--current-corpus','--index-receipt-diagnostic','--current-judgment-revision=1','--current-judgment-revision=2','--current-judgment-revision=3','--current-judgment-revision=4','--judgment-revision=1','--judgment-revision=2','--with-controls','--control-judgment-revision=1','--control-judgment-revision=2','--control-judgment-revision=3','--control-judgment-revision=4','--with-qx-control','--qx-judgment-revision=1','--qx-judgment-revision=2'].includes(arg),'Unsupported evaluation option');
assert.ok(!receiptDiagnostic||current,'Index-receipt diagnostic requires the current feature fixture');
if(current)assert.ok(!args.some(a=>a.startsWith('--')&&a!=='--current-corpus'&&a!=='--index-receipt-diagnostic'&&!a.startsWith('--current-judgment-revision=')),'Current fixture already includes its preserved historical judgment revisions and controls');
else assert.ok(!args.some(a=>a.startsWith('--current-judgment-revision=')),'Current judgment revisions require --current-corpus');
const currentRevision=args.includes('--current-judgment-revision=1')?1:args.includes('--current-judgment-revision=2')?2:args.includes('--current-judgment-revision=3')?3:4;
for(let judgmentRevision=2;current&&judgmentRevision<=currentRevision;judgmentRevision++){
 const overlay=JSON.parse(await readFile(`docs/phase4/fixtures/resurface-current-judgments-v${judgmentRevision}.json`,'utf8'));
 assert.equal(overlay.fixtureVersion,input.version);assert.equal(overlay.judgmentRevision,judgmentRevision);
 for(const {contextId,...judgment} of overlay.additions){
  const context=input.contexts.find(c=>c.id===contextId);assert.ok(context);
  assert.ok(context.candidates.some(c=>c.id===judgment.id));assert.ok(!context.judgments.some(j=>j.id===judgment.id),'Existing judgment cannot be silently overwritten');
  assert.ok(['USEFUL','SOMEWHAT USEFUL','IRRELEVANT','EXPECTED BUT MISSING'].includes(judgment.label));context.judgments.push(judgment);
 }
}
const revision=args.includes('--judgment-revision=1')?1:2;
const controlRevision=args.includes('--control-judgment-revision=1')?1:args.includes('--control-judgment-revision=2')?2:args.includes('--control-judgment-revision=3')?3:4;
const qxRevision=args.includes('--qx-judgment-revision=1')?1:2;
if(!current&&revision===2){
 const overlay=JSON.parse(await readFile('docs/phase4/fixtures/resurface-judgments-v2.json','utf8'));
 assert.equal(overlay.fixtureVersion,input.version);assert.equal(overlay.judgmentRevision,revision);
 for(const {contextId,...judgment} of overlay.additions){
  const context=input.contexts.find(c=>c.id===contextId);assert.ok(context);
  assert.ok(context.candidates.some(c=>c.id===judgment.id));assert.ok(!context.judgments.some(j=>j.id===judgment.id),'Existing judgment cannot be silently overwritten');
  assert.ok(['USEFUL','SOMEWHAT USEFUL','IRRELEVANT','EXPECTED BUT MISSING'].includes(judgment.label));context.judgments.push(judgment);
 }
}
if(args.includes('--with-controls')){
 const controls=JSON.parse(await readFile('docs/phase4/fixtures/resurface-positive-controls-v1.json','utf8'));
 assert.equal(controls.baseFixtureVersion,input.version);
 for(const control of controls.controls){assert.ok(!input.contexts.some(c=>c.id===control.id));input.contexts.push(control);}
 for(let judgmentRevision=2;judgmentRevision<=controlRevision;judgmentRevision++){
  const overlay=JSON.parse(await readFile(`docs/phase4/fixtures/resurface-control-judgments-v${judgmentRevision}.json`,'utf8'));
  assert.equal(overlay.controlFixtureVersion,controls.version);assert.equal(overlay.judgmentRevision,judgmentRevision);
  for(const {contextId,...judgment} of overlay.additions){
   const context=input.contexts.find(c=>c.id===contextId);assert.ok(context?.expectedId);
   assert.ok(context.candidates.some(c=>c.id===judgment.id));assert.ok(!context.judgments.some(j=>j.id===judgment.id));
   assert.ok(['USEFUL','SOMEWHAT USEFUL','IRRELEVANT','EXPECTED BUT MISSING'].includes(judgment.label));context.judgments.push(judgment);
  }
 }
}
if(args.includes('--with-qx-control')){
 assert.ok(args.includes('--with-controls'),'QX control requires the explicit control evaluation mode');
 const controls=JSON.parse(await readFile('docs/phase4/fixtures/resurface-qx-control-v1.json','utf8'));
 assert.equal(controls.baseFixtureVersion,input.version);
 for(const control of controls.controls){assert.ok(!input.contexts.some(c=>c.id===control.id));input.contexts.push(control);}
 if(qxRevision===2){
  const overlay=JSON.parse(await readFile('docs/phase4/fixtures/resurface-qx-judgments-v2.json','utf8'));
  assert.equal(overlay.controlFixtureVersion,controls.version);assert.equal(overlay.judgmentRevision,qxRevision);
  for(const {contextId,...judgment} of overlay.additions){
   const context=input.contexts.find(c=>c.id===contextId);assert.equal(context?.id,'C3');
   assert.ok(context.candidates.some(c=>c.id===judgment.id));assert.ok(!context.judgments.some(j=>j.id===judgment.id));
   assert.ok(['USEFUL','SOMEWHAT USEFUL','IRRELEVANT','EXPECTED BUT MISSING'].includes(judgment.label));context.judgments.push(judgment);
  }
 }
}
const built=await build({entryPoints:['lib/retrieval/scoring.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {computeResurfaceScore,applyDeterministicDiversity}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const variants=[
 {id:'baseline',description:'Current composite and zero-overlap semantic gate 0.65'},
 {id:'gate060',gate:.60,description:'Only lower zero-overlap semantic gate to 0.60'},
 {id:'strong-anchor',minAnchor:.60,description:'Require 60% keyword coverage to relax the 0.65 semantic gate'},
 {id:'owner-keywords-gate060',gate:.60,lexical:'owner',description:'Owner-note keyword coverage only, zero-overlap gate 0.60'},
 {id:'length-balanced',lexical:'length',description:'Reduce long-source keyword contribution, retain gate 0.65'},
 {id:'length-balanced-gate060',gate:.60,lexical:'length',description:'Reduce long-source keyword contribution with gate 0.60'},
 {id:'source-keywords-half-gate060',gate:.60,lexical:'source-half',description:'Half source-only keyword credit, preserve stronger owner coverage, gate 0.60; independent of document length'},
 {id:'semantic-primary-gate060',gate:.60,lexical:'none',description:'No keyword score contribution, gate 0.60, keep salience/concepts'},
];
if(receiptDiagnostic){
 const audit=JSON.parse(await readFile('docs/phase4/fixtures/resurface-index-receipts-v1.json','utf8'));
 assert.equal(audit.version,1);
 const bytes=await readFile('docs/phase4/fixtures/resurface-current-corpus-v2.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),audit.featureFixtureSha256);
 const byId=new Map(audit.rows.map(r=>[r.id,r]));
 for(const context of input.contexts)for(const c of context.candidates){
  c.currentIndexReceiptMatched=byId.get(c.id)?.currentIndexReceiptMatched===true;
  c.vectorBindingVerified=byId.get(c.id)?.vectorBindingVerified===true;
 }
 variants.push({id:'source-binding-strict',receiptFallback:'verified',description:'Additional semantic route requires verified current output/input binding; unavailable proof fails closed'});
 variants.push({id:'receipt-support-optimistic',receiptFallback:'optimistic',description:'Optimistic diagnostic assumes missing output binding for matched current capture-index receipts; NOT production eligibility'});
}
function score(candidate,variant){
 const {weights,floors}=input.config;
 const semantic=candidate.semanticScore>=floors.minSemanticFloor?candidate.semanticScore:0;
 let coverage=candidate.lexicalCoverage;
 if(variant.lexical==='owner')coverage=candidate.userLexicalCoverage;
 if(variant.lexical==='source-half'&&candidate.sourceLexicalCoverage>=coverage&&candidate.userLexicalCoverage<coverage){
  coverage=Math.max(candidate.userLexicalCoverage,coverage*.5);
 }
 if(variant.lexical==='length'&&candidate.sourceLexicalCoverage>=coverage&&candidate.userLexicalCoverage<coverage){
  // One fixed diagnostic formula, not a parameter search. A <=500-token source
  // is unchanged; longer-source lexical coverage is damped by sqrt(500/tokens).
  coverage=Math.max(candidate.userLexicalCoverage,coverage*Math.sqrt(Math.min(1,500/Math.max(1,candidate.sourceTokenLength))));
 }
 const lexical=variant.lexical==='none'?0:coverage*weights.lexical;
 const total=semantic*weights.semantic+lexical+(candidate.hasUser?weights.userSalience:0)+candidate.conceptScore*weights.conceptBoost;
 let qualifies=total>=floors.minQualificationScore;
 if((coverage===0||(variant.minAnchor!==undefined&&coverage<variant.minAnchor))&&semantic<(variant.gate??floors.weakSemanticFloor)&&candidate.conceptScore<floors.conceptMatchFloor)qualifies=false;
 if(semantic===0&&coverage<.60)qualifies=false;
 if(!qualifies&&variant.receiptFallback&&coverage===0&&semantic>=floors.minSemanticFloor&&total>=floors.minQualificationScore&&
    candidate.currentIndexReceiptMatched&&(variant.receiptFallback==='optimistic'||candidate.vectorBindingVerified))qualifies=true;
 return {score:total,qualifies,coverage};
}
function rank(context,variant){
 const rows=context.candidates.filter(c=>c.eligibleEvidence!==false).map(c=>({candidate:{id:c.id,authorId:c.authorId??undefined,sourceDomain:c.sourceDomain??undefined,evidence:c.hasUser?[{layer:'user'}]:[]},...score(c,variant)})).filter(c=>c.qualifies);
 rows.sort((a,b)=>b.score-a.score||a.candidate.id.localeCompare(b.candidate.id));
 return applyDeterministicDiversity(rows,input.config).map(r=>({id:r.candidate.id,score:r.score,coverage:r.coverage}));
}
const reports=[];
for(const variant of variants){
 const contexts=input.contexts.map(context=>{
  const top=rank(context,variant);const ids=top.map(r=>r.id);const judgments=new Map(context.judgments.map(j=>[j.id,j]));
  if(variant.id==='baseline'){
   assert.deepEqual(ids,context.frozenBaselineTop,'Offline baseline must reproduce the recorded diversified list');
   for(const c of context.candidates){const b=score(c,variant);assert.ok(Math.abs(b.score-c.baselineComposite)<1e-12);assert.equal(b.qualifies,c.baselineQualifies);}
   // Production scorer consistency for each feature row. The exact matching
   // token set below reconstructs baseline coverage without retaining source text.
   for(const c of context.candidates){
    const totalWords=[...new Set(context.terms.join(' ').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])];
    const covered=totalWords.slice(0,Math.round(c.lexicalCoverage*totalWords.length)).join(' ');
    const synthetic={id:c.id,evidence:[{id:'frozen',objectId:c.id,layer:c.hasUser?'user':'source',text:covered}],semanticScore:c.semanticScore,semanticConceptMatches:c.conceptScore?[{label:'frozen concept',score:c.conceptScore}]:[]};
    const actual=computeResurfaceScore({candidate:synthetic,terms:context.terms,config:input.config});
    assert.ok(Math.abs(actual.compositeScore-c.baselineComposite)<1e-12);assert.equal(actual.qualifies,c.baselineQualifies);
   }
  }
  const baselineIds=rank(context,variants[0]).map(r=>r.id);
  const positives=context.judgments.filter(j=>['USEFUL','SOMEWHAT USEFUL'].includes(j.label));
  return {id:context.id,question:context.question,scope:context.scope??'owner-rated design corpus',
   expectedControl:context.expectedId?{id:context.expectedId,rank:ids.indexOf(context.expectedId)+1||null,originalPipeline:context.originalPipeline,longSourceControl:context.longSourceControl??false}:null,
   top:top.map((row,i)=>({...row,rank:i+1,label:judgments.get(row.id)?.label??'UNRATED'})),
   knownPositiveTotal:positives.length,knownPositiveTop:positives.filter(j=>ids.includes(j.id)).length,
   usefulTop:top.filter(r=>judgments.get(r.id)?.label==='USEFUL').length,
   somewhatUsefulTop:top.filter(r=>judgments.get(r.id)?.label==='SOMEWHAT USEFUL').length,
   irrelevantTop:top.filter(r=>judgments.get(r.id)?.label==='IRRELEVANT').length,
   unjudgedTop:top.filter(r=>!judgments.has(r.id)).length,
   expectedMissing:context.judgments.filter(j=>j.label==='EXPECTED BUT MISSING').map(j=>({id:j.id,rank:ids.indexOf(j.id)+1||null})),
   lostPreviouslyVisiblePositives:positives.filter(j=>baselineIds.includes(j.id)&&!ids.includes(j.id)).map(j=>j.id),
   gainedJudgedPositives:positives.filter(j=>!baselineIds.includes(j.id)&&ids.includes(j.id)).map(j=>j.id),
   removedJudgedIrrelevant:context.judgments.filter(j=>j.label==='IRRELEVANT'&&baselineIds.includes(j.id)&&!ids.includes(j.id)).map(j=>j.id)};
 });
 // Keep the six judged-context metrics comparable; ungraded owner-selected
 // controls have separate expected-target coverage, not inferred USEFUL labels.
 const graded=contexts.filter(c=>!c.expectedControl);
 const sum=key=>graded.reduce((n,c)=>n+c[key],0);
 reports.push({...variant,contexts,summary:{knownPositiveTotal:sum('knownPositiveTotal'),knownPositiveTop:sum('knownPositiveTop'),usefulTop:sum('usefulTop'),somewhatUsefulTop:sum('somewhatUsefulTop'),irrelevantTop:sum('irrelevantTop'),unjudgedTop:sum('unjudgedTop'),
  lostPreviouslyVisiblePositives:graded.reduce((n,c)=>n+c.lostPreviouslyVisiblePositives.length,0),expectedMissingRecovered:graded.flatMap(c=>c.expectedMissing).filter(r=>r.rank!==null).length,
  controls:contexts.filter(c=>c.expectedControl).map(c=>({contextId:c.id,...c.expectedControl,knownPositiveTotal:c.knownPositiveTotal,knownPositiveTop:c.knownPositiveTop,usefulTop:c.usefulTop,somewhatUsefulTop:c.somewhatUsefulTop,irrelevantTop:c.irrelevantTop,unjudgedTop:c.unjudgedTop,lostPreviouslyVisiblePositives:c.lostPreviouslyVisiblePositives}))}});
}
const result={fixtureVersion:input.version,judgmentRevision:revision,controlJudgmentRevision:current?input.sourceFixtureVersions.controlJudgments:args.includes('--with-controls')?controlRevision:null,frozenAt:input.frozenAt,scope:input.scope,productionBaselineVerified:true,providerCalls:false,databaseAccess:false,applicationChanges:false,notes:['Ratings apply only to their exact item/context; ungraded wording remains unrated.','EXPECTED BUT MISSING is reported separately from USEFUL.','Historical fragments remain distinct rows; no hidden deduplication.',(current||args.includes('--with-controls'))?'Control ratings, when supplied, remain separate from six-context aggregates. C1R grades are applied by revision and its mode override preserves the historical ranking diagnostic; contextual people routing was subsequently corrected separately. Portfolio evidence is short, not a long-document control.':'No positive people-query controls are present in the six-context base set; it cannot certify global relevance.'],reports};
result.qxJudgmentRevision=current?input.sourceFixtureVersions.qxJudgments:args.includes('--with-qx-control')?qxRevision:null;
result.featureScope=current?'current-corpus-fixed-requests':'historical-feature-fixture';
result.currentJudgmentRevision=current?currentRevision:null;
if(receiptDiagnostic)result.indexReceiptDiagnostic={strictRequiresVerifiedOutputBinding:true,optimisticIsNotProductionEligibility:true,providerCalls:false,databaseAccess:false};
if(current){result.sourceFixtureVersions=input.sourceFixtureVersions;result.notes=['Fixed recorded requests and intended populations, not fresh planner runs.','Existing exact item/context grades are preserved; new admissions stay UNRATED.','EXPECTED BUT MISSING recovery is separate from USEFUL/SOMEWHAT USEFUL counts.','Historical fragments stay distinct; no hidden deduplication or label transfer.','Baseline lists reproduce the authoritative reader; unsupported evidence is excluded from ranking.','Historical fixture results remain separate and immutable.'];}
const outputPath=args.find(a=>!a.startsWith('--'));if(outputPath)await writeFile(outputPath,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({judgmentRevision:revision,productionBaselineVerified:true,comparisons:reports.map(r=>({id:r.id,...r.summary,sketchExpectedRank:r.contexts.find(c=>c.id==='Q19').expectedMissing[0]?.rank??null}))},null,2));
