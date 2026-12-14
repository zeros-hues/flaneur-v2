import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {build} from 'esbuild';
import postgres from 'postgres';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

const materials=process.argv[2]==='--materials-only';
const privatePath=`node_modules/.cache/flaneur/real-use-calibration-d1/${materials?'context-materials-private-v1':'context-evidence-private-v1'}.json`;
const manifestPath=`docs/phase4/fixtures/${materials?'context-materials-evidence-v1':'context-evidence-audit-v1'}.json`;
if(!process.argv.slice(2).length){
 console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,privatePath,manifestPath}));
}else{
 let db;
 try{
  assert.deepEqual(process.argv.slice(2),[materials?'--materials-only':'--read-only-local']);
  for(const path of [privatePath,manifestPath]){
   try{await readFile(path);throw Object.assign(new Error('Audit exists'),{code:'FROZEN_AUDIT_EXISTS'});}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  const frozen=JSON.parse(await readFile('docs/phase4/fixtures/resurface-live-receipt-v1.json','utf8'));
  const selected=new Set(materials?['99a85389-db35-45c0-9fde-5276c1bc29fd']:
   [frozen.proof.artifactId,'5f82b2ab-8269-4f8e-a649-ce40e2f62041',...frozen.contexts.find(c=>c.id==='Q9').baseline.map(r=>r.id)]);
  let attemptedProviderCalls=0;
  globalThis.fetch=async()=>{attemptedProviderCalls++;throw new Error('PROVIDER_FORBIDDEN_LOCAL_AUDIT');};
  const built=await build({stdin:{contents:"export {readRetrievalTransaction} from './lib/retrieval/postgres-reader';export {readIndexReceiptTransaction} from './lib/processing/postgres-index-receipt';",resolveDir:process.cwd()},
   bundle:true,write:false,platform:'node',format:'esm'});
  const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
  db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
  const rows=await db.begin('isolation level repeatable read read only',async sql=>{
   await sql`set local statement_timeout='20s'`;
   const [mode]=await sql`show transaction_read_only`;assert.equal(mode.transaction_read_only,'on');
   assert.deepEqual(await api.readIndexReceiptTransaction(sql,frozen.proof.snapshotId),{verified:true});
   // Recall mode here is an evidence projection only: no retrieval/ranking or embedding.
   const {output}=await api.readRetrievalTransaction(sql,{mode:'recall',terms:[],constraints:[]});
   return [...selected].map(id=>{
    const candidate=output.candidates.find(c=>c.id===id);assert.ok(candidate);
    return {id,evidence:candidate.evidence.filter(e=>e.objectId===id&&!e.filterOnly),
     judgments:frozen.contexts.flatMap(c=>c.judgments.filter(j=>j.id===id).map(j=>({context:c.id,label:j.label})))};
   });
  });
  assert.equal(attemptedProviderCalls,0);
  await mkdir('node_modules/.cache/flaneur/real-use-calibration-d1',{recursive:true});
  const recordedAt=new Date().toISOString();
  await writeFile(privatePath,JSON.stringify({recordedAt,scope:'Local evidence audit; never a model input or new relevance classification',rows},null,2)+'\n',{flag:'wx'});
  const manifest={version:1,recordedAt,databaseReadOnly:true,providerCalls:false,attemptedProviderCalls,
   productionRankingChanged:false,rawReviewPath:privatePath,sourceTextIncluded:false,
   rows:rows.map(row=>({id:row.id,judgments:row.judgments,evidence:row.evidence.map(e=>({id:e.id,objectId:e.objectId,
    layer:e.layer,verified:e.verified,characters:Array.from(e.text).length,textSha256:createHash('sha256').update(e.text).digest('hex'),
    provenance:e.provenance??null}))}))};
  await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'audited_local',objects:rows.length,evidenceRecords:rows.reduce((n,r)=>n+r.evidence.length,0),
   providerCalls:false,databaseReadOnly:true,rawTextPublished:false,privatePath,manifestPath}));
 }catch(e){safeFailure(e);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
