import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const built=await build({entryPoints:['lib/retrieval/evidence.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {retrieveEvidence}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const request=(terms,extra={})=>({mode:'recall',terms,constraints:[],...extra});
const candidate=(text,extra={})=>({id:'artifact',facts:[],evidence:[{id:'source',objectId:'artifact',text,layer:'source',verified:true,provenance:{snapshotId:'snapshot',representationId:'representation',startCodepoint:0,endCodepoint:text.length}}],...extra});
const run=(terms,text)=>retrieveEvidence(request(terms),[candidate(text)]);

test('Ray Gunn design query matches the captured designs without rewriting evidence',()=>{
 const source=candidate('Brad Bird talking about Ray Gunn. One of my weapons designs.');const before=structuredClone(source);
 const result=retrieveEvidence(request(['Ray','Gunn','weapons','design']),[source]);
 assert.equal(result.state,'matched');assert.deepEqual(result.matches[0].evidenceIds,['source']);assert.deepEqual(source,before);
});
test('Figma implemented query matches reimplement while retaining every other term',()=>{
 assert.equal(run(['Figma','tutorial','reimplemented','Blender'],'Figma tutorial: reimplement the timings in Blender.').state,'matched');
 assert.equal(run(['Figma','tutorial','reimplemented','Blender'],'Figma tutorial: reimplement the timings.').state,'no_match');
});
test('regular matching is symmetric for the bounded suffixes',()=>{
 for(const [left,right] of [['design','designs'],['reimplement','reimplemented'],['designs','designed']]){
  assert.equal(run([left],right).state,'matched');assert.equal(run([right],left).state,'matched');
 }
});
test('each requested word must still have evidence on the same object',()=>{
 const a=candidate('weapons designs');const b={...candidate('Ray Gunn'),id:'second',evidence:[{id:'second-source',objectId:'second',text:'Ray Gunn',layer:'source',verified:true}]};
 assert.equal(retrieveEvidence(request(['Ray','Gunn','design']),[a,b]).state,'no_match');
});
test('no prefix, synonym, irregular, silent-e or recursive stemming',()=>{
 for(const [query,text] of [['design','designer'],['design','designing'],['design','redesign'],['weapon','armament'],['mouse','mice'],['create','created'],['car','cars'],['design','designseds'],['unit','united']])assert.equal(run([query],text).state,'no_match',`${query}/${text}`);
});
test('capitalized names cannot borrow regular suffix forms',()=>{
 for(const [query,text] of [['William','williams'],['william','Williams'],['James','jame'],['Design','designs']])assert.equal(run([query],text).state,'no_match',`${query}/${text}`);
 assert.equal(run(['WILLIAMS'],'Williams').state,'matched');
});
test('numbers and non-ASCII words retain exact matching',()=>{
 assert.equal(run(['12345'],'12345s').state,'no_match');assert.equal(run(['café'],'cafés').state,'no_match');
 assert.equal(run(['CAFÉ'],'café').state,'matched');assert.equal(run(['12345'],'12345').state,'matched');
});
test('ss/us/is endings and short words do not produce misleading stems',()=>{
 for(const [query,text] of [['busines','business'],['campu','campus'],['basi','basis'],['new','news'],['art','arts']])assert.equal(run([query],text).state,'no_match');
});
test('filter-only relationship evidence cannot cover topical words',()=>{
 const c=candidate('designs');c.evidence[0].filterOnly=true;assert.equal(retrieveEvidence(request(['design']),[c]).state,'no_match');
});
test('foreign-object evidence cannot cover topical words',()=>{
 const c=candidate('designs');c.evidence[0].objectId='different';assert.equal(retrieveEvidence(request(['design']),[c]).state,'no_match');
});
test('factual values remain exact even when topical inflection matches',()=>{
 const c=candidate('designs');c.facts=[{field:'school',value:'Designs',evidenceId:'source'}];c.completeFields=['school'];
 assert.equal(retrieveEvidence(request(['design'],{constraints:[{field:'school',value:'Design'}]}),[c]).state,'no_match');
 assert.equal(retrieveEvidence(request(['design'],{constraints:[{field:'school',value:'Designs'}]}),[c]).state,'matched');
});
test('unverified factual support stays uncertain',()=>{
 const c=candidate('designs');c.evidence[0].verified=false;c.facts=[{field:'role',value:'design',evidenceId:'source'}];
 assert.equal(retrieveEvidence(request(['design'],{constraints:[{field:'role',value:'design'}]}),[c]).state,'uncertain');
});
test('date constraints retain exact interval qualification',()=>{
 const c=candidate('designs');c.encounters=[{occurredAt:'2026-10-21T00:00:00Z',evidenceId:'source'}];
 assert.equal(retrieveEvidence(request(['design'],{encounteredBetween:{start:'2026-10-20T00:00:00Z',end:'2026-10-22T00:00:00Z'}}),[c]).state,'matched');
 c.completeFields=['encounter_date'];assert.equal(retrieveEvidence(request(['design'],{encounteredBetween:{start:'2026-10-19T00:00:00Z',end:'2026-10-20T00:00:00Z'}}),[c]).state,'no_match');
});
test('Resurface does not gain Recall inflection coverage',()=>{
 assert.equal(retrieveEvidence(request(['design'],{mode:'resurface'}),[candidate('designs')]).state,'no_match');
});
test('empty Recall still abstains and exact punctuation/case matching persists',()=>{
 assert.equal(run([],'designs').state,'no_match');assert.equal(run(['RAY GUNN'],'Ray—Gunn').state,'matched');
});
