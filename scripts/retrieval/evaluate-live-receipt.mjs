import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import postgres from 'postgres';
import {loadCaptureEnvironment} from '../capture/next-env.mjs';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

// Current read-only features; only fixed question strings reach query embeddings.
// The extra qualification rule is evaluated locally, never installed in the app.
const args=process.argv.slice(2),path='docs/phase4/fixtures/resurface-live-receipt-v1.json';
if(!args.length){console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,output:path}));}
else{
 let db;
 try{
  if(args.length!==3||args[0]!=='--live'||args[1]!=='--request-id'||!/^[0-9a-f-]{36}$/i.test(args[2]))
   throw Object.assign(new Error('Invalid scope'),{code:'LIVE_RECEIPT_SCOPE_INVALID'});
  try{await readFile(path);throw Object.assign(new Error('Frozen report exists'),{code:'FROZEN_FIXTURE_EXISTS'});}catch(e){if(e.code!=='ENOENT')throw e;}
  const fixture=JSON.parse(await readFile('docs/phase4/fixtures/resurface-current-corpus-v2.json','utf8'));
  for(let rev=2;rev<=4;rev++){
   const overlay=JSON.parse(await readFile(`docs/phase4/fixtures/resurface-current-judgments-v${rev}.json`,'utf8'));
   for(const {contextId,...grade} of overlay.additions){const context=fixture.contexts.find(c=>c.id===contextId);
    assert.ok(context);assert.ok(!context.judgments.some(j=>j.id===grade.id));context.judgments.push(grade);}
  }
  loadCaptureEnvironment(process.cwd());
  const built=await build({stdin:{contents:`export {readRetrievalTransaction} from './lib/retrieval/postgres-reader';
export {retrieveEvidence} from './lib/retrieval/evidence';export {computeResurfaceScore,applyDeterministicDiversity} from './lib/retrieval/scoring';
export {SCORING_CONFIG} from './lib/retrieval/scoring-config';export {readIndexReceiptTransaction} from './lib/processing/postgres-index-receipt';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
  const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
  db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
  const report=await db.begin('isolation level repeatable read read only',async sql=>{
   await sql`set local statement_timeout='20s'`;
   const [mode]=await sql`show transaction_read_only`;assert.equal(mode.transaction_read_only,'on');
   const [proof]=await sql`select q.id as "requestId",q.snapshot_id as "snapshotId",c.target_id as "artifactId",c.run_id as "runId",
     c.representation_id as "representationId",c.index_fingerprint as "indexFingerprint",c.vector_digest as "vectorDigest"
     from public.capture_request q join public.processing_index_receipt c on c.snapshot_id=q.snapshot_id where q.id=${args[2]}`;
   assert.ok(proof);assert.deepEqual(await api.readIndexReceiptTransaction(sql,proof.snapshotId),{verified:true});
   const contexts=[];
   for(const original of fixture.contexts){
    const request={question:original.question,mode:'resurface',terms:original.terms,constraints:[],...(original.id==='C1R'?{objectKinds:['person']}:{})};
    const {output}=await api.readRetrievalTransaction(sql,request);
    assert.ok(output.candidates.some(c=>(c.semanticScore??0)>0));
    const authoritative=api.retrieveEvidence({...request,population:output.population},structuredClone(output.candidates));
    const features=output.candidates.map(candidate=>{
     const score=api.computeResurfaceScore({candidate,terms:request.terms});
     const eligible=candidate.evidence.some(e=>e.objectId===candidate.id&&!e.filterOnly);
     const bound=candidate.id===proof.artifactId;
     const fallback=!score.qualifies&&eligible&&bound&&score.lexicalComponent===0&&
       (candidate.semanticScore??0)>=api.SCORING_CONFIG.floors.minSemanticFloor&&
       score.compositeScore>=api.SCORING_CONFIG.floors.minQualificationScore;
     return {candidate,score:score.compositeScore,eligible,baseline:score.qualifies,strict:score.qualifies||fallback,
       fallback,verifiedBinding:bound,semantic:candidate.semanticScore??0,lexicalComponent:score.lexicalComponent};
    });
    const rank=kind=>{
     const sorted=features.filter(f=>f.eligible&&f[kind]).sort((a,b)=>b.score-a.score||a.candidate.id.localeCompare(b.candidate.id));
     return api.applyDeterministicDiversity(sorted,api.SCORING_CONFIG).map((f,i)=>({id:f.candidate.id,rank:i+1,score:f.score,
       label:original.judgments.find(j=>j.id===f.candidate.id)?.label??'UNRATED'}));
    };
    const baseline=rank('baseline'),strict=rank('strict');
    assert.deepEqual(baseline.map(r=>r.id),authoritative.matches.map(m=>m.candidate.id));
    const positive=j=>['USEFUL','SOMEWHAT USEFUL'].includes(j.label);
    const metrics=top=>({knownPositiveTop:top.filter(positive).length,irrelevantTop:top.filter(j=>j.label==='IRRELEVANT').length,
      unjudgedTop:top.filter(j=>j.label==='UNRATED').length,expectedMissing:top.filter(j=>j.label==='EXPECTED BUT MISSING').map(j=>({id:j.id,rank:j.rank}))});
    const added=strict.filter(j=>!baseline.some(b=>b.id===j.id));
    const lostPositives=baseline.filter(positive).filter(j=>!strict.some(s=>s.id===j.id));
    const ray=features.find(f=>f.candidate.id===proof.artifactId);
    contexts.push({id:original.id,question:original.question,population:output.population,
      judgments:original.judgments,baseline,strict,baselineMetrics:metrics(baseline),strictMetrics:metrics(strict),added,lostPositives,
      ray:ray?{id:ray.candidate.id,semantic:ray.semantic,lexicalComponent:ray.lexicalComponent,score:ray.score,
        baselineQualifies:ray.baseline,strictQualifies:ray.strict,verifiedBinding:true}:null,
      features:features.map(f=>({id:f.candidate.id,score:f.score,semantic:f.semantic,lexicalComponent:f.lexicalComponent,
        eligible:f.eligible,baseline:f.baseline,strict:f.strict,verifiedBinding:f.verifiedBinding,
        authorId:f.candidate.authorId??null,sourceDomain:f.candidate.sourceDomain??null,
        hasUser:f.candidate.evidence.some(e=>e.layer==='user')}))});
    console.log(JSON.stringify({context:original.id,baseline:metrics(baseline),strict:metrics(strict),added:added.map(a=>({id:a.id,label:a.label})),lostPositives:lostPositives.map(p=>p.id)}));
   }
   return {proof,contexts};
  });
  const summary=kind=>({knownPositiveTotal:report.contexts.flatMap(c=>c.judgments).filter(j=>['USEFUL','SOMEWHAT USEFUL'].includes(j.label)).length,
    knownPositiveTop:report.contexts.reduce((n,c)=>n+c[kind+'Metrics'].knownPositiveTop,0),
    irrelevantTop:report.contexts.reduce((n,c)=>n+c[kind+'Metrics'].irrelevantTop,0),unjudgedTop:report.contexts.reduce((n,c)=>n+c[kind+'Metrics'].unjudgedTop,0)});
  const frozen={version:1,recordedAt:new Date().toISOString(),databaseReadOnly:true,providerCalls:'query embeddings only',
    sourceProviderExport:false,applicationRankingChanged:false,productionBaselineVerified:true,
    scope:'Current fixed nine requests; strict local experiment uses only the single verified approved fresh Artifact receipt, never associated Person/Encounter rows',
    judgmentSource:'current-corpus-v2 plus current judgment overlays 2-4; exact object/context only',config:api.SCORING_CONFIG,
    baselineSummary:summary('baseline'),strictSummary:summary('strict'),...report};
  await writeFile(path,JSON.stringify(frozen,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'frozen',output:path,baseline:frozen.baselineSummary,strict:frozen.strictSummary,
    newKnownIrrelevant:report.contexts.flatMap(c=>c.added).filter(j=>j.label==='IRRELEVANT').length,
    lostKnownPositives:report.contexts.flatMap(c=>c.lostPositives).length}));
 }catch(error){safeFailure(error);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
