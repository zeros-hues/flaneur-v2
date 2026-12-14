import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import postgres from 'postgres';
import {loadCaptureEnvironment} from '../capture/next-env.mjs';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

// Administrative opt-in: only query strings are embedded; all SQL is read-only.
const path='docs/phase4/fixtures/resurface-current-corpus-v2.json';
if(process.argv[2]!=='--live'){
 console.log(JSON.stringify({status:'prepared',providerCalls:false,databaseAccess:false,output:path}));
}else{
 let db;
 try{
  try{await readFile(path);throw Object.assign(new Error('Frozen fixture already exists'),{code:'FROZEN_FIXTURE_EXISTS'});}catch(e){if(e.code!=='ENOENT')throw e;}
  loadCaptureEnvironment(process.cwd());
  const load=async name=>JSON.parse(await readFile(`docs/phase4/fixtures/${name}`,'utf8'));
  const base=await load('resurface-qualification-v1.json');
  const controls=await load('resurface-positive-controls-v1.json');
  const qx=await load('resurface-qx-control-v1.json');
  const contexts=[...base.contexts,...controls.controls,...qx.controls];
  for(const name of ['resurface-judgments-v2.json','resurface-control-judgments-v2.json','resurface-control-judgments-v3.json','resurface-control-judgments-v4.json','resurface-qx-judgments-v2.json']){
   for(const {contextId,...grade} of (await load(name)).additions){
    const c=contexts.find(c=>c.id===contextId);assert.ok(c);assert.ok(!c.judgments.some(j=>j.id===grade.id));c.judgments.push(grade);
   }
  }
  const built=await build({stdin:{contents:"export {readRetrievalTransaction} from './lib/retrieval/postgres-reader';export {retrieveEvidence} from './lib/retrieval/evidence';export {computeResurfaceScore,applyDeterministicDiversity} from './lib/retrieval/scoring';export {SCORING_CONFIG} from './lib/retrieval/scoring-config';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
  const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
  db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
  const wordArray=text=>text.normalize('NFKC').toLocaleLowerCase('en').match(/[\p{L}\p{N}]+/gu)??[];
  const refreshed=await db.begin('isolation level repeatable read read only',async sql=>{
   await sql`set local statement_timeout='20s'`;
   const labels=await sql`select r.id,r.kind,p.name,a.source_url as "sourceUrl" from public.object_ref r left join public.person p on p.id=r.id left join public.artifact a on a.id=r.id where r.archived_at is null and r.kind in('person','artifact','encounter')`;
   const metadata=new Map(labels.map(r=>[r.id,r]));
   const reports=[];
   for(const original of contexts){
    const request={question:original.question,mode:'resurface',terms:original.terms,constraints:[],...(original.id==='C1R'?{objectKinds:['person']}:{})};
    const {output}=await api.readRetrievalTransaction(sql,request);
    assert.ok(output.candidates.some(c=>(c.semanticScore??0)>0),'Semantic retrieval unavailable; do not freeze fallback as equivalent');
    const retrieved=api.retrieveEvidence({...request,population:output.population},structuredClone(output.candidates));
    const queryWords=new Set(request.terms.flatMap(wordArray));
    const coverage=es=>{const words=new Set(es.flatMap(e=>wordArray(e.text)));return queryWords.size?[...queryWords].filter(w=>words.has(w)).length/queryWords.size:0;};
    const candidates=output.candidates.map(c=>{
     const evidence=c.evidence.filter(e=>e.objectId===c.id&&!e.filterOnly);
     const users=evidence.filter(e=>e.layer==='user'||e.id.startsWith('legacy-note:'));
     const sources=evidence.filter(e=>e.layer==='source');
     const score=api.computeResurfaceScore({candidate:c,terms:request.terms});const label=metadata.get(c.id);assert.ok(label);
     let sourceUrl=null;try{const u=new URL(label.sourceUrl);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password){u.search='';u.hash='';sourceUrl=u.href;}}catch{/* No source URL for this object. */}
     return {id:c.id,kind:label.kind,name:label.name??null,sourceUrl,semanticScore:c.semanticScore??0,
      conceptScore:score.conceptComponent/api.SCORING_CONFIG.weights.conceptBoost,lexicalCoverage:coverage(evidence),
      userLexicalCoverage:coverage(users),sourceLexicalCoverage:coverage(sources),
      sourceTokenLength:Math.max(0,...sources.map(e=>wordArray(e.text).length)),hasUser:users.length>0,
      eligibleEvidence:evidence.length>0,sourceDomain:c.sourceDomain??null,authorId:c.authorId??null,
      baselineComposite:score.compositeScore,baselineQualifies:score.qualifies};
    });
    const rows=candidates.filter(c=>c.baselineQualifies&&c.eligibleEvidence).map(c=>({candidate:{id:c.id,evidence:c.hasUser?[{layer:'user'}]:[],authorId:c.authorId??undefined,sourceDomain:c.sourceDomain??undefined},score:c.baselineComposite}));
    rows.sort((a,b)=>b.score-a.score||a.candidate.id.localeCompare(b.candidate.id));
    const top=api.applyDeterministicDiversity(rows,api.SCORING_CONFIG).map(r=>r.candidate.id);
    assert.deepEqual(top,retrieved.matches.map(m=>m.candidate.id),'Feature baseline must reproduce authoritative retrieval');
    reports.push({id:original.id,question:original.question,terms:request.terms,request,population:output.population,
     scope:'Current-corpus fixed-request diagnostic; original topical terms and owner labels, intended generic scope / explicit people scope; planner bypassed',
     frozenBaselineTop:top,originalTop:top,judgments:original.judgments,candidates,
     ...(original.expectedId?{expectedId:original.expectedId,originalPipeline:original.originalPipeline}:{}),
     missingJudgedCandidates:original.judgments.filter(j=>!candidates.some(c=>c.id===j.id)).map(j=>j.id)});
    console.log(JSON.stringify({id:original.id,population:output.population.total,top:top.length,judgments:original.judgments.length}));
   }
   return reports;
  });
  const fixture={version:2,frozenAt:new Date().toISOString(),scope:'Current-corpus fixed-request qualification diagnostics; not fresh planner runs or new owner judgments',
   config:api.SCORING_CONFIG,sourceFixtureVersions:{base:1,baseJudgments:2,controls:1,controlJudgments:4,qx:1,qxJudgments:2},
   providerInput:'query strings only',databaseReadOnly:true,rawSourceIncluded:false,embeddingVectorsIncluded:false,contexts:refreshed};
  await writeFile(path,JSON.stringify(fixture,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'frozen',path,contexts:refreshed.length,rows:refreshed.reduce((n,c)=>n+c.candidates.length,0)}));
 }catch(e){safeFailure(e);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
