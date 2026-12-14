import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import postgres from 'postgres';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

const output='docs/phase4/fixtures/resurface-index-receipts-v1.json';
if(process.argv[2]!=='--live'){
 console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,output}));
}else{
 let db;
 try{
  try{await readFile(output);throw Object.assign(new Error('Audit exists'),{code:'FROZEN_AUDIT_EXISTS'});}catch(e){if(e.code!=='ENOENT')throw e;}
  const bytes=await readFile('docs/phase4/fixtures/resurface-current-corpus-v2.json');const fixture=JSON.parse(bytes);
  const ids=[...new Set(fixture.contexts.flatMap(c=>c.candidates.map(c=>c.id)))];
  const built=await build({stdin:{contents:"export {semanticInput,semanticFingerprint} from './lib/processing/capture-semantic';export {EMBEDDING_MODEL} from './lib/enrich/config';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
  const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
  db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
  const audit=await db.begin('isolation level repeatable read read only',async sql=>{
   await sql`set local statement_timeout='15s'`;
   const columns=await sql`select table_name,column_name from information_schema.columns where table_schema='public' and table_name in('artifact','processing_run','processing_job') order by table_name,column_name`;
   const latest=await sql`select distinct on(s.artifact_id) s.artifact_id as id,s.id as "snapshotId",a.embedding_model as model,a.item_embedding is not null as "hasVector" from public.snapshot s join public.capture_request q on q.snapshot_id=s.id join public.artifact a on a.id=s.artifact_id where s.artifact_id=any(${ids}) order by s.artifact_id,q.received_at desc,s.id desc`;
   const rows=[];
   for(const row of latest){
    const input=await api.semanticInput(sql,row.snapshotId);
    let receiptMatched=false;
    if(input){
     const expected=api.semanticFingerprint(input,'index');
     const jobs=await sql`select j.id from public.processing_job j join public.processing_head h on h.scope_key=j.scope_key and h.input_fingerprint=j.input_fingerprint where j.scope_key=${'index:object:'+row.id} and j.input_fingerprint=${expected} and j.snapshot_id=${row.snapshotId} and j.target_id=${row.id} and j.kind='index' and j.state='succeeded' and exists(select 1 from public.processing_run r where r.job_id=j.id and r.input_fingerprint=j.input_fingerprint and r.outcome='succeeded' and r.model=${api.EMBEDDING_MODEL})`;
     receiptMatched=jobs.length===1&&row.hasVector&&row.model===api.EMBEDDING_MODEL;
    }
    rows.push({id:row.id,snapshotId:row.snapshotId,currentIndexReceiptMatched:receiptMatched,vectorBindingVerified:false,
     bindingStatus:'output_digest_not_recorded',activeSemanticInput:!!input});
   }
   return {columns,rows};
  });
  const report={version:1,recordedAt:new Date().toISOString(),featureFixtureSha256:createHash('sha256').update(bytes).digest('hex'),
   scope:'Receipt metadata association only; no verified binding of current vector output to the input is claimed',
   databaseReadOnly:true,providerCalls:false,rawSourceIncluded:false,vectorValuesIncluded:false,...audit};
  await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'audited',objects:ids.length,captureArtifactRows:audit.rows.length,matchedReceipts:audit.rows.filter(r=>r.currentIndexReceiptMatched).length,verifiedOutputBindings:0}));
 }catch(e){safeFailure(e);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
