// Build-time only. Copies reviewed runtime code and its installed dependency closure.
// No install, environment-file read, provider, database or application activation.
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,readdir,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve,join,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(join(root,'package.json'));
const fail=()=>{throw Error('MEDIA_PACKAGE_BUILD_INVALID');};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const namePattern=/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/;
function inside(parent,child){const path=relative(parent,child);return path!==''&&!isAbsolute(path)&&path!=='..'&&!path.startsWith('..'+sep);}
async function packageFile(name,from){
  if(!namePattern.test(name))return fail();
  const resolver=createRequire(from);
  for(const entry of [`${name}/package.json`,`${name}/package`]){
    try{return resolver.resolve(entry);}catch(error){if(!['MODULE_NOT_FOUND','ERR_PACKAGE_PATH_NOT_EXPORTED'].includes(error.code))throw error;}
  }
  // Sharp's public exports hide package.json; resolve its trusted entry and walk
  // only toward the matching package root rather than bypassing module resolution.
  let directory=dirname(resolver.resolve(name));
  for(let depth=0;depth<5;depth++){
    const file=join(directory,'package.json');
    try{if(JSON.parse(await readFile(file,'utf8')).name===name)return file;}catch(error){if(error.code!=='ENOENT')throw error;}
    directory=dirname(directory);
  }
  throw Error(`MEDIA_PACKAGE_DEPENDENCY_UNRESOLVED:${name}`);
}
export async function stageDecoderPackage(destination){
  const target=resolve(destination),parent=await realpath(dirname(target));
  if(parent!==dirname(target))fail(); // Do not stage through a symlinked output ancestor.
  const sourceModules=await realpath(join(root,'node_modules'));
  const app=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
  if(app.dependencies.sharp!=='0.35.4'||lock.packages[''].dependencies.sharp!==app.dependencies.sharp)fail();
  const platform=process.platform,arch=process.arch;
  const libc=platform==='linux'?(require('detect-libc').isNonGlibcLinuxSync()?'musl':'glibc'):null;
  const runtime=`${platform}${libc==='musl'?'musl':''}-${arch}`;
  const packages=new Map(),pending=[{name:'sharp',from:join(root,'package.json')}];
  while(pending.length){
    const {name,from}=pending.shift(),file=await packageFile(name,from),directory=await realpath(dirname(file));
    if(!inside(sourceModules,directory))fail();
    const pkg=JSON.parse(await readFile(file,'utf8'));
    const locked=lock.packages[relative(root,directory).split(sep).join('/')];
    if(pkg.name!==name||!locked||locked.version!==pkg.version)fail();
    if(packages.has(name)){if(packages.get(name).version!==pkg.version)fail();continue;}
    packages.set(name,{name,version:pkg.version,directory});
    for(const dependency of Object.keys(pkg.dependencies??{}))pending.push({name:dependency,from:file});
    if(name==='sharp'){
      if(pkg.version!==app.dependencies.sharp)fail();
      const native=`@img/sharp-${runtime}`,vips=`@img/sharp-libvips-${runtime}`;
      if(!pkg.optionalDependencies?.[native])fail();
      pending.push({name:native,from:file});
      if(pkg.optionalDependencies?.[vips])pending.push({name:vips,from:file});
    }
    // The selected native binding may itself declare its matching libvips package.
    for(const dependency of Object.keys(pkg.optionalDependencies??{}))if(dependency===`@img/sharp-libvips-${runtime}`)
      pending.push({name:dependency,from:file});
  }
  await mkdir(target); // Never overwrite an existing artifact.
  const files=[];let totalBytes=0;
  async function put(path,bytes){
    totalBytes+=bytes.length;if(files.length>=2048||totalBytes>128*1024*1024)fail();
    const output=resolve(target,path);if(!inside(target,output))fail();
    await mkdir(dirname(output),{recursive:true});await writeFile(output,bytes,{flag:'wx'});
    files.push({path,bytes:bytes.length,sha256:sha(bytes)});
  }
  async function copy(directory,prefix){
    for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
      if(entry.name==='node_modules')continue; // Dependency closure is explicitly resolved above.
      const file=join(directory,entry.name),stat=await lstat(file);
      if(stat.isSymbolicLink())fail();
      const path=`${prefix}/${entry.name}`;
      if(stat.isDirectory())await copy(file,path);else if(stat.isFile())await put(path,await readFile(file));else fail();
    }
  }
  await put('decoder-worker.mjs',await readFile(join(root,'lib/media/decoder-worker.mjs')));
  await put('decoder-bytes.mjs',await readFile(join(root,'lib/media/decoder-bytes.mjs')));
  await put('package.json',Buffer.from(JSON.stringify({name:'flaneur-isolated-media-decoder',private:true,type:'module',dependencies:{sharp:app.dependencies.sharp}},null,2)+'\n'));
  for(const pkg of [...packages.values()].sort((a,b)=>a.name.localeCompare(b.name)))await copy(pkg.directory,`node_modules/${pkg.name}`);
  files.sort((a,b)=>a.path.localeCompare(b.path));
  const manifest={version:1,contract:'media-decoder-package-v1',platform,arch,libc,nodeAbi:process.versions.modules,
    sharpVersion:app.dependencies.sharp,worker:'decoder-worker.mjs',files,
    packages:[...packages.values()].map(({name,version})=>({name,version})).sort((a,b)=>a.name.localeCompare(b.name))};
  const bytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');await writeFile(join(target,'decoder-manifest.json'),bytes,{flag:'wx'});
  return {directory:target,manifestHash:sha(bytes),fileCount:files.length,totalBytes,target:{platform,arch,libc},sharpVersion:manifest.sharpVersion};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    if(process.argv.length!==2)fail();
    const parent=join(root,'node_modules/.cache/flaneur/decoder-packages');await mkdir(parent,{recursive:true});
    const result=await stageDecoderPackage(join(parent,`native-${process.platform}-${process.arch}-${Date.now()}-${process.pid}`));
    console.log(JSON.stringify({status:'staged',...result,liveMediaEnabled:false}));
  }catch{console.error(JSON.stringify({status:'failed',code:'MEDIA_PACKAGE_BUILD_INVALID'}));process.exitCode=1;}
}
