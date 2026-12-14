// Inspect synthetic output aggregate metadata only; never a release allowlist.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {inspectOutputLinks} from './inspect-output-links.mjs';
import {inspectVercelLayout} from './inspect-vercel-layout.mjs';
const cache=resolve('node_modules/.cache/flaneur');
const m=JSON.parse(await readFile(join(cache,'vercel-smoke-current.json'),'utf8'));
const project=resolve(m.directory);if(!project.startsWith(cache+sep))throw Error('SYNTHETIC_PROJECT_PATH_INVALID');
const counts=await inspectOutputLinks(join(project,'.vercel/output'));
const layout=await inspectVercelLayout(project);
console.log(JSON.stringify({syntheticLayout:layout}));
const effectiveDecoderAssets=counts.decoderAssets+layout.filePathMapDecoderAssets;
const summary={platform:process.platform,node:process.versions.node,...counts,
  packagingMode:layout.packagingMode,filePathMapCount:layout.filePathMapCount,
  filePathMapDecoderAssets:layout.filePathMapDecoderAssets,filePathMapDecoderMissing:layout.filePathMapDecoderMissing,
  filePathMapOutside:layout.filePathMapOutside,filePathMapEnvFiles:layout.filePathMapEnvFiles,
  probeRouteFound:layout.probeRouteFound,vercelIgnoreDecoderCollision:layout.vercelIgnoreDecoderCollision,
  effectiveDecoderAssets,reviewedAllowlist:false,releaseGatePassed:false,realImages:0,databaseAccess:false,providerCalls:0};
console.log(JSON.stringify(summary));
if(!counts.functions||!effectiveDecoderAssets||!layout.probeRouteFound||counts.environmentFiles||
  layout.filePathMapEnvFiles||counts.linksOutside||counts.linksMissing||layout.filePathMapOutside||
  layout.filePathMapDecoderMissing||layout.vercelIgnoreDecoderCollision)throw Error('OUTPUT_INSPECTION_FAILED');
await writeFile(join(cache,'vercel-linux-output-summary.json'),JSON.stringify(summary,null,2)+'\n');
