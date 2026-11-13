import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { MEDIA_BYTES, MediaError, mediaDecoded, hashBytes } from './contracts';

let activeProcess = false;
const reportSchema = z.strictObject({ type: z.literal('success'), decoded: mediaDecoded,
  metrics: z.strictObject({ peakRssBytes: z.number().int().nonnegative(), elapsedMs: z.number().nonnegative() }) });
const errorSchema = z.strictObject({ type: z.literal('error'), code: z.enum([
  'MEDIA_BYTE_LIMIT','MEDIA_TYPE_INVALID','MEDIA_CONTAINER_INVALID','MEDIA_ANIMATION_UNSUPPORTED',
  'MEDIA_METADATA_UNSUPPORTED','MEDIA_DECODE_MISMATCH','MEDIA_MEMORY_LIMIT','MEDIA_DECODE_FAILED',
]) });
/** Prepared Node-only runner. A trusted caller supplies the packaged worker file, never a request path. */
export function createMediaProcessDecoder(workerFile: URL, options: { timeoutMs?: number; rssLimitBytes?: number } = {}) {
  if (workerFile.protocol !== 'file:') throw new Error('MEDIA_WORKER_FILE_REQUIRED');
  const timeoutMs = options.timeoutMs ?? 5000, rssLimitBytes = options.rssLimitBytes ?? 384 * 1024 * 1024;
  if (!Number.isInteger(timeoutMs) || timeoutMs<25 || timeoutMs>5000 || !Number.isInteger(rssLimitBytes) ||
    rssLimitBytes<1024*1024 || rssLimitBytes>384*1024*1024) throw new Error('MEDIA_DECODER_BUDGET_INVALID');
  return async (input: Buffer, mime: string) => {
    if (!Buffer.isBuffer(input) || !input.length || input.length>MEDIA_BYTES) throw new MediaError('media_body_limit',413);
    if (!['image/png','image/jpeg'].includes(mime)) throw new MediaError('media_type_invalid',415);
    if (activeProcess) throw new MediaError('media_decoder_busy',503);
    activeProcess = true;
    const bytes = Buffer.from(input);
    try {
      return await new Promise<z.infer<typeof reportSchema>>((resolve,reject) => {
        const env: NodeJS.ProcessEnv = { TZ:'UTC', NODE_ENV:'production' };
        // No credentials, NODE_OPTIONS or application environment in the worker.
        for(const key of ['SystemRoot','WINDIR','PATH','TEMP','TMP','LANG'])if(process.env[key])env[key]=process.env[key];
        const child = spawn(process.execPath,['--max-old-space-size=64',fileURLToPath(workerFile),mime,String(rssLimitBytes)],
          { env, stdio:['pipe','pipe','ignore'],windowsHide:true });
        let output = '', failure: MediaError | null = null;
        const stop = (code: string) => { failure ??= new MediaError(code,503); child.kill('SIGKILL'); };
        const timer = setTimeout(()=>stop('media_decoder_timeout'),timeoutMs);
        child.on('error',()=>stop('media_decoder_process_failed'));
        child.stdin.on('error',()=>{});
        child.stdout.on('data',(data: Buffer)=>{
          if (Buffer.byteLength(output)+data.length>4096)stop('media_decoder_protocol_failed');
          else output+=data.toString('utf8');
        });
        child.on('close',code=>{
          clearTimeout(timer);
          // Only actual process/stdio closure releases the slot, not kill() returning true.
          if(failure){reject(failure);return;}
          try {
            const parsed: unknown = JSON.parse(output), error = errorSchema.safeParse(parsed);
            if(error.success){reject(new MediaError(error.data.code==='MEDIA_MEMORY_LIMIT'?'media_decoder_memory_limit':'media_decode_rejected',422));return;}
            const report = reportSchema.parse(parsed);
            if(code!==0 || report.decoded.byteLength!==bytes.length || report.decoded.byteHash!==hashBytes(bytes) ||
              report.decoded.mime!==mime || report.metrics.peakRssBytes>rssLimitBytes)
              throw new Error('invalid worker result');
            resolve(report);
          }catch{reject(new MediaError('media_decoder_protocol_failed',503));}
        });
        child.stdin.end(bytes);
      });
    } finally { activeProcess = false; }
  };
}
