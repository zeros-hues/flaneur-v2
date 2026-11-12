import { readFile, readdir, lstat, realpath } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { z } from 'zod';
import { hashBytes } from './contracts';
import { createMediaProcessDecoder } from './decoder-process';

const manifestSchema = z.strictObject({ version: z.literal(1), contract: z.literal('media-decoder-package-v1'),
  platform: z.string(), arch: z.string(), libc: z.enum(['glibc','musl']).nullable(), nodeAbi: z.string(),
  sharpVersion: z.literal('0.35.4'), worker: z.literal('decoder-worker.mjs'),
  files: z.array(z.strictObject({ path: z.string().min(1).max(512), bytes: z.number().int().nonnegative().max(128*1024*1024),
    sha256: z.string().regex(/^[a-f0-9]{64}$/) })).min(3).max(2048),
  packages: z.array(z.strictObject({ name: z.string(), version: z.string() })).min(1).max(64),
});
function fail(): never { throw new Error('MEDIA_PACKAGE_INVALID'); }
/** Prepared Node-only factory. Package root/hash are deployment configuration,
 * never request fields. No import.meta-relative worker paths or native parent imports.
 * Deployment must keep the verified artifact immutable after this one-time check.
 */
export async function createPackagedMediaDecoder(rootUrl: URL, expectedManifestHash: string,
  options: { timeoutMs?: number; rssLimitBytes?: number } = {}) {
  if (rootUrl.protocol!=='file:' || rootUrl.search || rootUrl.hash || !/^[a-f0-9]{64}$/.test(expectedManifestHash)) fail();
  const root=await realpath(fileURLToPath(rootUrl));
  async function safeFile(path: string) {
    if (path.includes('\\') || path.includes(':') || path.split('/').some(part=>!part || part==='.' || part==='..')) fail();
    const file=resolve(root,path),rel=relative(root,file);
    if (!rel || isAbsolute(rel) || rel==='..' || rel.startsWith('..'+sep)) fail();
    let current=root;
    for(const part of path.split('/')){current=resolve(current,part);if((await lstat(current)).isSymbolicLink())fail();}
    const stat=await lstat(file);if(!stat.isFile())fail();return {file,size:stat.size};
  }
  const manifestFile=await safeFile('decoder-manifest.json');if(manifestFile.size>256*1024)fail();
  const bytes=await readFile(manifestFile.file);if(hashBytes(bytes)!==expectedManifestHash)fail();
  const manifest=manifestSchema.parse(JSON.parse(bytes.toString('utf8')));
  const header=process.platform==='linux'?(process.report.getReport() as { header?: { glibcVersionRuntime?: string } }).header:null;
  const libc=process.platform==='linux'?(header?.glibcVersionRuntime?'glibc':'musl'):null;
  if(manifest.platform!==process.platform||manifest.arch!==process.arch||manifest.libc!==libc||manifest.nodeAbi!==process.versions.modules)fail();
  const paths=new Set<string>();let total=0;
  for(const item of manifest.files){
    if(paths.has(item.path))fail();paths.add(item.path);
    const file=await safeFile(item.path);total+=file.size;if(total>128*1024*1024||file.size!==item.bytes)fail();
    if(hashBytes(await readFile(file.file))!==item.sha256)fail();
  }
  if(!paths.has('decoder-worker.mjs')||!paths.has('decoder-bytes.mjs')||!paths.has('node_modules/sharp/package.json'))fail();
  const inventory=new Set<string>();
  async function walk(directory: string,prefix='') {
    for(const item of await readdir(directory,{withFileTypes:true})){
      const path=prefix+item.name;
      if(item.isSymbolicLink())fail();
      if(item.isDirectory())await walk(resolve(directory,item.name),path+'/');
      else if(item.isFile()){inventory.add(path);if(inventory.size>2049)fail();}else fail();
    }
  }
  await walk(root);inventory.delete('decoder-manifest.json');
  if(inventory.size!==paths.size||[...inventory].some(path=>!paths.has(path)))fail();
  return createMediaProcessDecoder(pathToFileURL(resolve(root,manifest.worker)),options);
}
