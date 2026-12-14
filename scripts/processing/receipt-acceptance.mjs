import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { databaseUrl,safeFailure } from '../phase0/environment.mjs';

// An explicit request UUID is mandatory; never starts watch mode or a broad drain.
const args=process.argv.slice(2);
if(!args.length){
  console.log(JSON.stringify({status:'prepared',databaseAccess:false,providerCalls:false,
    requires:'--process-approved --request-id <UUID>; separate approval for this fresh capture required'}));
}else{
  let connection;
  try{
    if(args.length!==3||args[0]!=='--process-approved'||args[1]!=='--request-id'||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(args[2]))
      throw Object.assign(new Error('Invalid receipt scope'),{code:'INDEX_RECEIPT_REQUEST_INVALID'});
    const outfile=resolve('node_modules/.cache/flaneur/receipt-acceptance.mjs');
    await build({stdin:{contents:`export {runCaptureCycle} from './scripts/processing/capture-runtime';
export {liveCaptureProviders} from './lib/processing/capture-semantic';
export {readIndexReceipt} from './lib/processing/postgres-index-receipt';`,resolveDir:process.cwd()},
      outfile,bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'silent'});
    const api=await import(pathToFileURL(outfile).href);
    connection=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
    const result=await api.runCaptureCycle(connection,process.env,api.liveCaptureProviders,
      {maxJobs:5,maxRuntimeMs:300000,leaseDurationMs:300000},args[2]);
    const [capture]=await connection`select snapshot_id from public.capture_request where id=${args[2]}`;
    const verdict=await api.readIndexReceipt(connection,capture.snapshot_id);
    console.log(JSON.stringify({status:'receipt_acceptance',requestId:args[2],snapshotId:capture.snapshot_id,
      result,binding:verdict,historicalQueue:false,rankingChanged:false}));
    if(!verdict.verified)process.exitCode=1;
  }catch(error){safeFailure(error);process.exitCode=1;}finally{if(connection)await connection.end({timeout:2});}
}
