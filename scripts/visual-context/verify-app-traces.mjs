// Fail-closed verifier for built Next.js .nft.json route traces.
// Parses trace metadata only; never reads traced file contents or .env values.
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertDecoderDeploymentTrace } from './deployment-trace.mjs';
import { ignoresPathByVercelIgnore } from './inspect-vercel-layout.mjs';
import {
  DECODER_BINDING_FILE,
  DECODER_PACKAGE_SUBDIR,
  DECODER_RUNTIME_DIR,
  MEDIA_UPLOAD_ROUTE,
  mediaStagingEnabled,
} from '../../lib/media/packaging-config.mjs';

const ENV_SEGMENT = /^\.env(?:\.|$)/;
const fail = code => { throw new Error(code); };
const inside = (base, child) => {
  const rel = relative(base, child);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));
};

async function collectNftFiles(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isSymbolicLink()) fail('APP_TRACE_SYMLINK_IN_SERVER_BUILD');
    if (entry.isDirectory()) await collectNftFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.nft.json')) out.push(full);
  }
  return out;
}

function appRouteFromNft(serverDir, nftPath) {
  const rel = relative(serverDir, nftPath).split(sep).join('/');
  if (!rel.startsWith('app/') || !rel.endsWith('/route.js.nft.json')) return null;
  return '/' + rel.slice('app/'.length, -'/route.js.nft.json'.length);
}

export async function verifyAppTraces({
  repositoryRoot,
  projectRoot = repositoryRoot,
  mode = 'disabled',
  mediaRoute = MEDIA_UPLOAD_ROUTE,
} = {}) {
  if (!['disabled', 'staged'].includes(mode)) fail('APP_TRACE_MODE_INVALID');
  const repoReal = await realpath(resolve(repositoryRoot));
  const projectReal = await realpath(resolve(projectRoot));
  if (!inside(repoReal, projectReal)) fail('APP_TRACE_PROJECT_OUTSIDE_REPO');
  const serverDir = join(projectReal, '.next/server');
  let serverReal;
  try {
    serverReal = await realpath(serverDir);
  } catch (error) {
    if (error.code === 'ENOENT') fail('APP_TRACE_BUILD_MISSING');
    throw error;
  }
  if (!inside(projectReal, serverReal)) fail('APP_TRACE_SERVER_ESCAPE');

  const nftFiles = (await collectNftFiles(serverReal)).sort();
  if (!nftFiles.length) fail('APP_TRACE_FILES_MISSING');

  let totalEntries = 0;
  let mediaRouteNft = null;
  let apiRouteCount = 0;
  let mediaRoutesChecked = 0;

  for (const nftPath of nftFiles) {
    const route = appRouteFromNft(serverReal, nftPath);
    const isMediaRoute = Boolean(route && (route === mediaRoute || route.startsWith('/api/media/')));
    if (route?.startsWith('/api/')) apiRouteCount++;
    if (isMediaRoute) mediaRoutesChecked++;
    if (route === mediaRoute) mediaRouteNft = nftPath;

    const trace = JSON.parse(await readFile(nftPath, 'utf8'));
    if (!trace || !Array.isArray(trace.files)) fail('APP_TRACE_MANIFEST_INVALID');
    const traceDir = dirname(nftPath);

    for (const raw of trace.files) {
      totalEntries++;
      const target = resolve(traceDir, raw);
      if (!inside(repoReal, target)) fail('APP_TRACE_PATH_ESCAPE');
      const relRepo = relative(repoReal, target).split(sep).join('/');
      if (relRepo.split('/').some(part => ENV_SEGMENT.test(part))) fail('APP_TRACE_ENV_INCLUDED');
      try {
        await lstat(target);
      } catch (error) {
        if (error.code === 'ENOENT') fail('APP_TRACE_MISSING_FILE');
        throw error;
      }
      const inDecoder = relRepo.split('/').includes(DECODER_RUNTIME_DIR);
      const inLibMedia = relRepo === 'lib/media' || relRepo.startsWith('lib/media/');
      if (mode === 'disabled' && inDecoder) {
        fail('APP_TRACE_UNEXPECTED_DECODER_ASSET');
      }
      if (!isMediaRoute && inLibMedia) {
        fail('APP_TRACE_UNEXPECTED_MEDIA_ASSET');
      }
      if (mode === 'staged' && route !== mediaRoute && inDecoder) {
        fail('APP_TRACE_CONTROL_CONTAMINATED');
      }
    }
  }

  let stagedSummary = null;
  if (mode === 'staged') {
    if (!mediaRouteNft) fail('APP_TRACE_MEDIA_ROUTE_MISSING');
    const artifactDir = resolve(projectReal, DECODER_PACKAGE_SUBDIR);
    const manifest = JSON.parse(await readFile(join(artifactDir, 'decoder-manifest.json'), 'utf8'));
    const assetPaths = ['decoder-manifest.json', ...manifest.files.map(item => item.path)];
    const routeFile = mediaRouteNft.slice(0, -'.nft.json'.length);
    const trace = JSON.parse(await readFile(mediaRouteNft, 'utf8'));
    const bindingTarget = resolve(projectReal, DECODER_BINDING_FILE);
    const tracedAbsolute = new Set([
      routeFile,
      ...trace.files.map(entry => resolve(dirname(mediaRouteNft), entry)),
    ]);
    // Binding JSON is an explicit sibling manifest if traced; keep package closure strict.
    const traceWithoutBinding = new Set([...tracedAbsolute].filter(file => file !== bindingTarget));
    const selected = assertDecoderDeploymentTrace({
      repository: repoReal,
      project: projectReal,
      artifact: artifactDir,
      assetPaths,
      files: traceWithoutBinding,
    });
    let ignoreText = null;
    try {
      ignoreText = await readFile(join(projectReal, '.vercelignore'), 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (ignoreText) {
      for (const asset of assetPaths) {
        const relPosix = `${DECODER_PACKAGE_SUBDIR}/${asset}`;
        if (ignoresPathByVercelIgnore(ignoreText, relPosix)) fail('APP_TRACE_VERCELIGNORE_COLLISION');
      }
    }
    stagedSummary = {
      mediaRoute,
      declaredDecoderAssets: assetPaths.length,
      verifiedFiles: selected.size,
      bindingIncluded: tracedAbsolute.has(bindingTarget),
    };
  }

  return {
    status: 'verified',
    mode,
    nftFilesChecked: nftFiles.length,
    apiRoutesChecked: apiRouteCount,
    mediaRoutesChecked,
    totalTraceEntries: totalEntries,
    envEntries: 0,
    escapingEntries: 0,
    missingEntries: 0,
    staged: stagedSummary,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const mode = process.argv.includes('--staged') || mediaStagingEnabled(process.env) ? 'staged' : 'disabled';
  verifyAppTraces({ repositoryRoot: repoRoot, projectRoot: repoRoot, mode })
    .then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => {
      console.error(JSON.stringify({
        status: 'failed',
        mode,
        code: /^[A-Z_]+$/.test(error.message) ? error.message : 'APP_TRACE_VERIFICATION_FAILED',
      }));
      process.exitCode = 1;
    });
}
