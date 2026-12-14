import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {parseHTML} from 'linkedom';
import postgres from 'postgres';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

const privatePath='node_modules/.cache/flaneur/real-use-calibration-d1/ray-media-private-v1.json';
const manifestPath='docs/phase4/fixtures/ray-media-audit-v1.json';
if(process.argv.length===2)console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,mediaFetches:false}));
else{
 let db;
 try{
  assert.deepEqual(process.argv.slice(2),['--read-only-local']);
  for(const path of [privatePath,manifestPath]){try{await readFile(path);throw Object.assign(new Error('Audit exists'),{code:'FROZEN_AUDIT_EXISTS'});}catch(e){if(e.code!=='ENOENT')throw e;}}
  globalThis.fetch=async()=>{throw new Error('NETWORK_MEDIA_FORBIDDEN');};
  const proof=JSON.parse(await readFile('docs/phase4/fixtures/ray-live-receipt-proof-v1.json','utf8'));
  db=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
  const [snapshot]=await db.begin('isolation level repeatable read read only',async sql=>{
   await sql`set local statement_timeout='15s'`;
   const [mode]=await sql`show transaction_read_only`;assert.equal(mode.transaction_read_only,'on');
   return sql`select id,content_gzip,content_hash from public.snapshot where id=${proof.snapshotId}`;
  });
  assert.ok(snapshot);
  const bytes=gunzipSync(snapshot.content_gzip,{maxOutputLength:10000000});
  assert.equal(createHash('sha256').update(bytes).digest('hex'),snapshot.content_hash);
  const {document}=parseHTML(bytes.toString('utf8'));
  const roots=document.querySelectorAll('[role="listitem"][componentkey^="update-card-focus"]');assert.equal(roots.length,1);
  const root=roots[0];
  const images=[...root.querySelectorAll('img')].map((image,i)=>({index:i,alt:image.getAttribute('alt'),title:image.getAttribute('title'),
   ariaLabel:image.getAttribute('aria-label'),hasSrc:!!image.getAttribute('src'),hasDataSrc:!!image.getAttribute('data-delayed-url')}));
  const result={version:1,snapshotId:proof.snapshotId,sourceHashVerified:true,databaseReadOnly:true,providerCalls:false,
   mediaFetches:false,images,videos:root.querySelectorAll('video').length,canvases:root.querySelectorAll('canvas').length,
   imageDescriptionNodes:[...root.querySelectorAll('figcaption,[itemprop="caption"],[itemprop="description"]')].map(n=>n.textContent)};
  await writeFile(privatePath,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  const hash=text=>text===null?null:createHash('sha256').update(text).digest('hex');
  await writeFile(manifestPath,JSON.stringify({...result,images:images.map(i=>({index:i.index,hasSrc:i.hasSrc,hasDataSrc:i.hasDataSrc,
   altCharacters:i.alt?.length??0,altSha256:hash(i.alt),titleCharacters:i.title?.length??0,ariaLabelCharacters:i.ariaLabel?.length??0})),
   imageDescriptionNodes:result.imageDescriptionNodes.map(text=>({characters:text.length,sha256:hash(text)}))},null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'audited_stored_dom',snapshotId:proof.snapshotId,images:images.length,videos:result.videos,
   descriptionNodes:result.imageDescriptionNodes.length,mediaFetches:false,providerCalls:false,databaseReadOnly:true,privatePath,manifestPath}));
 }catch(e){safeFailure(e);process.exitCode=1;}finally{if(db)await db.end({timeout:2});}
}
