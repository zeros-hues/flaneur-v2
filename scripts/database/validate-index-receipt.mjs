import assert from 'node:assert/strict';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { build } from 'esbuild';
import postgres from 'postgres';
import { databaseUrl,safeFailure } from '../phase0/environment.mjs';

// Never executed implicitly by the ordinary migration or validation runners.
if(process.argv[2]!=='--rollback-sql'){
  console.log(JSON.stringify({status:'prepared',databaseAccess:false,migration:'0018_index_receipts',providerCalls:false}));
}else{
  let db;let stage='setup';
  try{
    const bundled=await build({entryPoints:['scripts/database/validate-index-receipt.ts'],bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
    // packages:external needs a file URL so Node resolves local dependencies.
    const {writeFile}=await import('node:fs/promises');const {resolve}=await import('node:path');const {pathToFileURL}=await import('node:url');
    const file=resolve('node_modules/.cache/flaneur/validate-index-receipt.mjs');await writeFile(file,bundled.outputFiles[0].text);
    const {validateIndexReceipt}=await import(pathToFileURL(file).href);
    const local=readMigrationFiles({migrationsFolder:'db/migrations'});
    assert.equal(local.length,19);assert.equal(local.at(-1).sql[0].includes('processing_index_receipt'),true);
    db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
    const state=()=>db`select (select count(*) from public.snapshot)::text as snapshots,
      (select count(*) from public.processing_run)::text as runs,(select count(*) from public.artifact)::text as artifacts,
      (select count(*) from public.capture_request)::text as captures,(select count(*) from public.encounter)::text as encounters,
      (select count(*) from public.observation)::text as observations,(select count(*) from public.object_ref)::text as refs,
      (select count(*) from public.processing_job)::text as jobs,(select count(*) from public.processing_head)::text as heads,
      (select count(*) from public.snapshot_representation)::text as representations,
      (select jsonb_agg(jsonb_build_array(hash,created_at) order by created_at) from drizzle.__drizzle_migrations) as ledger,
      to_regclass('public.processing_index_receipt') is not null as receipt_table,
      to_regprocedure('public.processing_index_vector_digest(public.vector,text)') is not null as digest_function,
      to_regprocedure('public.guard_processing_index_receipt()') is not null as guard_function,
      to_regprocedure('public.check_processing_index_receipt_completion()') is not null as completion_function`;
    const before=await state();
    const rollback=new Error('INDEX_RECEIPT_VALIDATION_ROLLBACK');let checks=0;
    let validationError;
    try{await db.begin('isolation level read committed',async sql=>{
      await sql`set local statement_timeout='30s'`;await sql`set local lock_timeout='5s'`;
      await sql`select pg_advisory_xact_lock(1790703955,2)`;
      const ledger=await sql`select hash,created_at from drizzle.__drizzle_migrations order by created_at`;
      assert.ok(ledger.length===18||ledger.length===19);
      for(let i=0;i<ledger.length;i++){assert.equal(ledger[i].hash,local[i].hash);assert.equal(Number(ledger[i].created_at),local[i].folderMillis);}
      if(ledger.length===18)for(const statement of local[18].sql)await sql.unsafe(statement);
      checks=await validateIndexReceipt(sql,value=>{stage=value;});
      await sql`set constraints all immediate`;throw rollback;
    });}catch(e){if(e!==rollback)validationError=e;}
    const after=await state();
    assert.deepEqual(after,before);checks++;
    if(validationError)throw validationError;
    console.log(JSON.stringify({status:'passed',checks,rollbackOnly:true,permanentChanges:false,providerCalls:false}));
  }catch(e){console.error(JSON.stringify({stage}));safeFailure(e);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
