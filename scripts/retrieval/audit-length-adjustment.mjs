import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {build} from 'esbuild';

// Synthetic sensitivity only. No owner grades, real-source replay, database,
// environment loading or providers. Hold semantic/keyword/owner signals fixed.
const bundled=await build({stdin:{contents:`export {computeResurfaceScore} from './lib/retrieval/scoring';export {SCORING_CONFIG} from './lib/retrieval/scoring-config';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const {computeResurfaceScore,SCORING_CONFIG}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const terms=['alpha','beta','gamma','delta','epsilon'];
const cases=[
 {id:'source-only',semantic:.55,userNote:null},
 {id:'generic-owner-note',semantic:.64,userNote:'personal reminder'},
 {id:'matching-owner-note',semantic:.64,userNote:'alpha beta gamma'},
];
const results=[];
for(const item of cases){
 const rows=[];
 for(const tokens of [500,1500,5000,20000]){
  const text='alpha beta gamma '+Array.from({length:tokens-3},()=> 'filler').join(' ');
  const evidence=[{id:'synthetic-source',objectId:'synthetic',text,layer:'source',verified:true}];
  if(item.userNote)evidence.push({id:'synthetic-note',objectId:'synthetic',text:item.userNote,layer:'user',verified:true});
  const candidate={id:'synthetic',evidence,semanticScore:item.semantic};
  const baseline=computeResurfaceScore({candidate,terms});
  const ownerCoverage=item.id==='matching-owner-note'?.6:0;
  const coverage=Math.max(ownerCoverage,.6*Math.sqrt(Math.min(1,500/tokens)));
  const score=item.semantic*SCORING_CONFIG.weights.semantic+coverage*SCORING_CONFIG.weights.lexical+(item.userNote?SCORING_CONFIG.weights.userSalience:0);
  const qualifies=score>=SCORING_CONFIG.floors.minQualificationScore;
  rows.push({sourceTokens:tokens,baselineScore:baseline.compositeScore,baselineQualifies:baseline.qualifies,candidateScore:score,candidateQualifies:qualifies,syntheticOwnerGrade:null});
 }
 assert.ok(rows.every(row=>row.baselineQualifies));
 assert.ok(rows.every(row=>Math.abs(row.baselineScore-rows[0].baselineScore)<1e-12));
 assert.ok(Math.abs(rows[0].candidateScore-rows[0].baselineScore)<1e-12);
 if(item.id==='source-only')assert.equal(rows.find(row=>row.sourceTokens===5000).candidateQualifies,false);
 if(item.id==='matching-owner-note')assert.ok(rows.every(row=>Math.abs(row.candidateScore-rows[0].candidateScore)<1e-12));
 results.push({id:item.id,semantic:item.semantic,keywordCoverage:.6,rows});
}
const report={synthetic:true,providerCalls:false,databaseAccess:false,applicationChanges:false,results,
 conclusion:'The proposed length adjustment can reject a baseline-qualified source solely as unrelated text length grows. This exposes a safety risk, not a confirmed owner-rated long-document defect. Matching owner cues mask the risk; they do not validate source-only long-document behavior.'};
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
