// Create synthetic offline project settings, never Vercel credentials or app env.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
const root=process.cwd(),cache=resolve('node_modules/.cache/flaneur');
const m=JSON.parse(await readFile(join(cache,'vercel-smoke-current.json'),'utf8'));
const project=resolve(m.directory);
if(!project.startsWith(cache+sep))throw Error('SYNTHETIC_PROJECT_PATH_INVALID');
const dir=join(project,'.vercel');await mkdir(dir,{recursive:true});
await writeFile(join(dir,'project.json'),JSON.stringify({projectId:'prj_synthetic',orgId:'team_synthetic',projectName:'synthetic-media-output',settings:{framework:'nextjs',nodeVersion:'22.x',rootDirectory:null,buildCommand:null,installCommand:null,outputDirectory:null,devCommand:null,directoryListing:false}}));
await writeFile(join(dir,'.env.production.local'),'');
console.log(JSON.stringify({prepared:true,credentials:false,syntheticSettings:true}));
