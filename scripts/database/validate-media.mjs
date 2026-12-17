// Prepared only by default. --rollback-sql validates migration 0019_snapshot_media
// against either a 19-entry (pending 0019) or 20-entry (installed 0019) Neon schema;
// all synthetic fixtures and any pending DDL roll back completely.
if(process.argv.length===2){
  console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,permanentChanges:false,
    migration:'0019_snapshot_media'}));
}else if(process.argv.length!==3||process.argv[2]!=='--rollback-sql'){
  console.error(JSON.stringify({status:'failed',code:'MEDIA_VALIDATION_ARGUMENTS_INVALID'}));process.exitCode=1;
}else{
  let db;let stage='setup',statementIndex=null;
  try{
    const {mkdir,writeFile}=await import('node:fs/promises');const {resolve}=await import('node:path');
    const {pathToFileURL}=await import('node:url');const {build}=await import('esbuild');
    const {default:postgres}=await import('postgres');const {databaseUrl}=await import('../phase0/environment.mjs');
    const {default:assert}=await import('node:assert/strict');
    const {readMigrationFiles}=await import('drizzle-orm/migrator');
    const migrations=readMigrationFiles({migrationsFolder:'db/migrations'});
    assert.equal(migrations.length,20);
    const migration0019=migrations[19];
    assert.equal(migration0019.sql.length,19);
    assert.equal(migration0019.sql[0].includes('snapshot_media_intent'),true);
    const bundle=await build({entryPoints:['scripts/database/validate-media.ts'],bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
    await mkdir('node_modules/.cache/flaneur',{recursive:true});const file=resolve('node_modules/.cache/flaneur/validate-media.mjs');
    await writeFile(file,bundle.outputFiles[0].contents);const {validateMedia,validateMediaEnrollmentConcurrency,validateMediaLockOrderConcurrency}=await import(pathToFileURL(file).href);
    stage='baseline';
    db=postgres(databaseUrl('DIRECT_URL'),{max:3,connect_timeout:15,onnotice:()=>{}});
    const state=()=>db`select (select count(*)::text from public.snapshot) as snapshots,
      (select count(*)::text from public.capture_request) as captures,(select count(*)::text from public.encounter) as encounters,
      (select count(*)::text from public.object_ref) as refs,(select count(*)::text from public.artifact) as artifacts,
      (select count(*)::text from public.processing_job) as jobs,(select count(*)::text from public.processing_head) as heads,
      (select count(*)::text from public.processing_run) as runs,
      (select jsonb_agg(jsonb_build_array(hash,created_at) order by created_at) from drizzle.__drizzle_migrations) as ledger,
      (select array_agg(tablename order by tablename) from pg_tables where schemaname='public') as tables,
      (select array_agg(p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public') as functions`;
    const mediaCounts=()=>db`select
      (select count(*)::text from public.snapshot_media_intent) as intents,
      (select count(*)::text from public.snapshot_media_state) as states,
      (select count(*)::text from public.snapshot_media_receipt) as receipts,
      (select count(*)::text from public.snapshot_media_payload) as payloads`;
    const before=await state(),rollback=new Error('MEDIA_VALIDATION_ROLLBACK');let checks=0,validationError;
    const appliedCount=before[0].ledger.length;
    assert.ok(appliedCount===19||appliedCount===20);
    const installed=appliedCount===20;
    assert.equal(before[0].tables.includes('snapshot_media_intent'),installed);
    for(let index=0;index<appliedCount;index++){
      assert.equal(before[0].ledger[index][0],migrations[index].hash);
      assert.equal(Number(before[0].ledger[index][1]),migrations[index].folderMillis);
    }
    const beforeMedia=installed?await mediaCounts():null;
    stage='capture_enrollment_concurrency';
    let concurrencyChecks=0;
    try{
      concurrencyChecks=await validateMediaEnrollmentConcurrency(db);
      stage='media_lock_order_concurrency';
      concurrencyChecks+=await validateMediaLockOrderConcurrency(db);
    }
    catch(error){
      assert.deepEqual(await state(),before);
      if(installed)assert.deepEqual(await mediaCounts(),beforeMedia);
      throw error;
    }
    try{await db.begin('isolation level read committed',async sql=>{
      await sql`set local statement_timeout='30s'`;await sql`set local lock_timeout='5s'`;
      await sql`select pg_advisory_xact_lock(1790703955,2)`;
      stage='ledger';const [guard]=await sql`select to_regclass('public.snapshot_media_intent') is not null as installed,
        (select count(*)::int from drizzle.__drizzle_migrations) as ledger`;
      assert.equal(guard.installed,installed);assert.equal(guard.ledger,appliedCount);
      const ledger=await sql`select hash,created_at from drizzle.__drizzle_migrations order by created_at`;
      for(let index=0;index<appliedCount;index++){
        assert.equal(ledger[index].hash,migrations[index].hash);assert.equal(Number(ledger[index].created_at),migrations[index].folderMillis);
      }
      if(!installed){
        stage='migration_0019';
        for(let index=0;index<migration0019.sql.length;index++){
          statementIndex=index;
          await sql.unsafe(migration0019.sql[index]);
        }
        statementIndex=null;
      }
      stage='adapter';checks=await validateMedia(sql,value=>{stage=value;});
      stage='completion';await sql`set constraints all immediate`;throw rollback;
    });}catch(error){if(error!==rollback)validationError=error;}
    const failedStage=stage;stage='rollback_check';
    assert.deepEqual(await state(),before);
    if(installed)assert.deepEqual(await mediaCounts(),beforeMedia);
    checks++;
    stage=failedStage;
    if(validationError)throw validationError;
    console.log(JSON.stringify({status:'passed',checks:checks+concurrencyChecks,concurrencyChecks,
      schemaInstalled:installed,rollbackOnly:true,permanentChanges:false,providerCalls:false}));
  }catch(error){
    console.error(JSON.stringify({stage,...(statementIndex!==null?{statementIndex}:{})}));
    const {safeFailure}=await import('../phase0/environment.mjs');safeFailure(error);process.exitCode=1;
  }finally{await db?.end({timeout:2});}
}
