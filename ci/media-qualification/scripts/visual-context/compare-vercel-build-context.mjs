// Compare only synthetic output metadata; no credentials or file contents logged.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,join,relative,sep,isAbsolute} from 'node:path';
import {inspectOutputLinks} from './inspect-output-links.mjs';
import {inspectVercelLayout} from './inspect-vercel-layout.mjs';
const cache=resolve('node_modules/.cache/flaneur'),m=JSON.parse(await readFile(join(cache,'vercel-smoke-current.json'),'utf8'));
const nested=await realpath(resolve(m.directory));if(!nested.startsWith(cache+sep))throw Error('NESTED_FIXTURE_INVALID');
const temp=await realpath(process.env.RUNNER_TEMP||'');const control=await realpath(join(temp,'flaneur-vercel-control'));
const rel=relative(temp,control);if(isAbsolute(rel)||rel!== 'flaneur-vercel-control')throw Error('CONTROL_FIXTURE_INVALID');
for(const [name,project] of [['nested',nested],['control',control]]){
 const counts=await inspectOutputLinks(join(project,'.vercel/output'));
 const layout=await inspectVercelLayout(project);
 console.log(JSON.stringify({case:name,counts,layout}));
}
