import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  buildNextMediaConfig,
  MEDIA_UPLOAD_ROUTE,
  MEDIA_STAGE_ENV,
  mediaStagingEnabled,
} from '../../lib/media/packaging-config.mjs';
import { verifyAppTraces } from './verify-app-traces.mjs';
import { stageAppDecoder, cleanAppDecoder } from './stage-app-decoder.mjs';

async function setupBuild(t) {
  const cache = resolve('node_modules/.cache/flaneur');
  await mkdir(cache, { recursive: true });
  const repo = await mkdtemp(join(cache, 'app-packaging-test-'));
  t.after(async () => {
    if (repo.startsWith(join(cache, 'app-packaging-test-'))) {
      await rm(repo, { recursive: true, force: true });
    }
  });
  await mkdir(join(repo, '.next/server/app/api/health'), { recursive: true });
  await mkdir(join(repo, 'node_modules/next'), { recursive: true });
  await writeFile(join(repo, 'package.json'), '{"name":"synthetic","private":true}\n');
  await writeFile(join(repo, 'node_modules/next/server.js'), 'module.exports = {};\n');
  await writeFile(join(repo, '.next/server/app/api/health/route.js'), 'module.exports = {};\n');
  await writeFile(
    join(repo, '.next/server/app/api/health/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../package.json', '../../../../../node_modules/next/server.js'] })
  );
  return repo;
}

test('packaging config defaults off and scopes decoder includes/excludes only when opted in', () => {
  assert.equal(mediaStagingEnabled({}), false);
  assert.equal(mediaStagingEnabled({ [MEDIA_STAGE_ENV]: '0' }), false);
  assert.equal(mediaStagingEnabled({ [MEDIA_STAGE_ENV]: '1' }), true);

  const off = buildNextMediaConfig({ root: '/repo', stageMediaDecoder: false });
  assert.deepEqual(off.outputFileTracingIncludes, {});
  assert.ok(off.outputFileTracingExcludes['/*'].includes('./.env*'));
  assert.equal(off.outputFileTracingExcludes[MEDIA_UPLOAD_ROUTE], undefined);

  const on = buildNextMediaConfig({ root: '/repo', stageMediaDecoder: true });
  assert.deepEqual(on.outputFileTracingIncludes[MEDIA_UPLOAD_ROUTE], [
    './decoder-runtime/package/**/*',
    './decoder-runtime/binding.json',
  ]);
  assert.ok(on.outputFileTracingExcludes[MEDIA_UPLOAD_ROUTE].includes('./app/**/*'));
  assert.ok(on.outputFileTracingExcludes[MEDIA_UPLOAD_ROUTE].includes('./.env*'));
});

test('verifyAppTraces passes clean default-off build and rejects env, escape, or media leakage', async t => {
  const repo = await setupBuild(t);
  const ok = await verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'disabled' });
  assert.equal(ok.status, 'verified');
  assert.equal(ok.mode, 'disabled');
  assert.equal(ok.nftFilesChecked, 1);
  assert.equal(ok.envEntries, 0);

  // Rejects .env sentinel in any route trace.
  await writeFile(join(repo, '.env.test'), 'synthetic');
  await writeFile(
    join(repo, '.next/server/app/api/health/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../.env.test'] })
  );
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'disabled' }),
    /APP_TRACE_ENV_INCLUDED/
  );

  // Rejects unexpected decoder-runtime asset while disabled.
  await mkdir(join(repo, 'decoder-runtime/package'), { recursive: true });
  await writeFile(join(repo, 'decoder-runtime/package/decoder-worker.mjs'), 'synthetic');
  await writeFile(
    join(repo, '.next/server/app/api/health/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../decoder-runtime/package/decoder-worker.mjs'] })
  );
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'disabled' }),
    /APP_TRACE_UNEXPECTED_MEDIA_ASSET/
  );

  // Rejects unexpected live media route while disabled.
  await writeFile(
    join(repo, '.next/server/app/api/health/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../package.json'] })
  );
  await mkdir(join(repo, '.next/server/app/api/media/v1/upload'), { recursive: true });
  await writeFile(join(repo, '.next/server/app/api/media/v1/upload/route.js'), 'synthetic');
  await writeFile(
    join(repo, '.next/server/app/api/media/v1/upload/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../../../package.json'] })
  );
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'disabled' }),
    /APP_TRACE_UNEXPECTED_MEDIA_ROUTE/
  );
});

test('verifyAppTraces enforces staged media boundary, control isolation, and anchored .vercelignore', async t => {
  const repo = await setupBuild(t);
  const pkgDir = join(repo, 'decoder-runtime/package');
  await mkdir(join(pkgDir, 'node_modules/sharp'), { recursive: true });
  await writeFile(join(pkgDir, 'decoder-worker.mjs'), 'worker');
  await writeFile(join(pkgDir, 'node_modules/sharp/package.json'), '{"name":"sharp"}');
  await writeFile(
    join(pkgDir, 'decoder-manifest.json'),
    JSON.stringify({
      version: 1,
      files: [{ path: 'decoder-worker.mjs' }, { path: 'node_modules/sharp/package.json' }],
    })
  );
  await writeFile(join(repo, 'decoder-runtime/binding.json'), '{"manifestHash":"abc"}');
  await writeFile(join(repo, '.vercelignore'), '/node_modules/\n/.next/\n/.git/\n.env*\n');

  const uploadDir = join(repo, '.next/server/app/api/media/v1/upload');
  await mkdir(uploadDir, { recursive: true });
  await writeFile(join(uploadDir, 'route.js'), 'route');
  const validUploadFiles = [
    '../../../../../../../package.json',
    '../../../../../../../node_modules/next/server.js',
    '../../../../../../../decoder-runtime/binding.json',
    '../../../../../../../decoder-runtime/package/decoder-manifest.json',
    '../../../../../../../decoder-runtime/package/decoder-worker.mjs',
    '../../../../../../../decoder-runtime/package/node_modules/sharp/package.json',
  ];
  await writeFile(join(uploadDir, 'route.js.nft.json'), JSON.stringify({ version: 1, files: validUploadFiles }));

  const staged = await verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'staged' });
  assert.equal(staged.status, 'verified');
  assert.equal(staged.staged.declaredDecoderAssets, 3);
  assert.equal(staged.staged.bindingIncluded, true);

  // Unanchored node_modules/ in .vercelignore fails closed.
  await writeFile(join(repo, '.vercelignore'), 'node_modules/\n/.next/\n');
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'staged' }),
    /APP_TRACE_VERCELIGNORE_COLLISION/
  );
  await writeFile(join(repo, '.vercelignore'), '/node_modules/\n/.next/\n');

  // Private/source file traced into upload route fails closed.
  await mkdir(join(repo, 'private'), { recursive: true });
  await writeFile(join(repo, 'private/secret.txt'), 'synthetic');
  await writeFile(
    join(uploadDir, 'route.js.nft.json'),
    JSON.stringify({ version: 1, files: [...validUploadFiles, '../../../../../../../private/secret.txt'] })
  );
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'staged' }),
    /MEDIA_TRACE_PRIVATE_OR_SOURCE_INCLUDED/
  );
  await writeFile(join(uploadDir, 'route.js.nft.json'), JSON.stringify({ version: 1, files: validUploadFiles }));

  // Control route tracing decoder-runtime fails closed.
  await writeFile(
    join(repo, '.next/server/app/api/health/route.js.nft.json'),
    JSON.stringify({ version: 1, files: ['../../../../../decoder-runtime/package/decoder-worker.mjs'] })
  );
  await assert.rejects(
    verifyAppTraces({ repositoryRoot: repo, projectRoot: repo, mode: 'staged' }),
    /APP_TRACE_CONTROL_CONTAMINATED/
  );
});

test('stageAppDecoder stages native package + binding.json and cleanAppDecoder removes it safely', async t => {
  const repo = await setupBuild(t);
  const staged = await stageAppDecoder(repo);
  assert.equal(staged.status, 'staged');
  assert.equal(staged.liveMediaEnabled, false);
  assert.equal(staged.sharpVersion, '0.35.4');
  assert.match(staged.manifestHash, /^[0-9a-f]{64}$/);
  assert.ok(staged.fileCount >= 3);
  const cleaned = await cleanAppDecoder(repo);
  assert.equal(cleaned.cleaned, true);
  const again = await cleanAppDecoder(repo);
  assert.equal(again.cleaned, false);
});
