// Opt-in build-time staging for the isolated native media decoder artifact.
// Never reads .env, touches DB, or activates live media routes.
import { mkdir, rm, realpath, lstat, writeFile } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stageDecoderPackage } from './package-decoder.mjs';
import { DECODER_RUNTIME_DIR, DECODER_PACKAGE_SUBDIR, DECODER_BINDING_FILE } from '../../lib/media/packaging-config.mjs';

const fail = code => { throw new Error(code); };
const inside = (base, child) => {
  const rel = relative(base, child);
  return !!rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
};

async function assertSafeOwnedTarget(rootReal, targetPath) {
  const target = resolve(rootReal, targetPath);
  if (!inside(rootReal, target)) fail('APP_DECODER_PATH_INVALID');
  try {
    const info = await lstat(target);
    if (info.isSymbolicLink()) fail('APP_DECODER_SYMLINK_REJECTED');
    const actual = await realpath(target);
    if (!inside(rootReal, actual)) fail('APP_DECODER_PATH_INVALID');
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function cleanAppDecoder(projectRoot) {
  const rootReal = await realpath(resolve(projectRoot));
  const runtimeDir = resolve(rootReal, DECODER_RUNTIME_DIR);
  if (await assertSafeOwnedTarget(rootReal, DECODER_RUNTIME_DIR)) {
    await rm(runtimeDir, { recursive: true, force: true });
    return { cleaned: true, directory: DECODER_RUNTIME_DIR };
  }
  return { cleaned: false, directory: DECODER_RUNTIME_DIR };
}

export async function stageAppDecoder(projectRoot) {
  const rootReal = await realpath(resolve(projectRoot));
  const runtimeDir = resolve(rootReal, DECODER_RUNTIME_DIR);
  await mkdir(runtimeDir, { recursive: true });
  if ((await lstat(runtimeDir)).isSymbolicLink() || await realpath(runtimeDir) !== runtimeDir) {
    fail('APP_DECODER_SYMLINK_REJECTED');
  }
  const packageDir = resolve(rootReal, DECODER_PACKAGE_SUBDIR);
  if (await assertSafeOwnedTarget(rootReal, DECODER_PACKAGE_SUBDIR)) {
    await rm(packageDir, { recursive: true, force: true });
  }
  const artifact = await stageDecoderPackage(packageDir);
  const binding = {
    version: 1,
    contract: 'media-decoder-package-v1',
    manifestHash: artifact.manifestHash,
    platform: artifact.target.platform,
    arch: artifact.target.arch,
    libc: artifact.target.libc,
    nodeAbi: process.versions.modules,
    sharpVersion: artifact.sharpVersion,
    fileCount: artifact.fileCount,
  };
  await writeFile(resolve(rootReal, DECODER_BINDING_FILE), JSON.stringify(binding, null, 2) + '\n');
  return {
    status: 'staged',
    directory: DECODER_PACKAGE_SUBDIR,
    bindingFile: DECODER_BINDING_FILE,
    ...binding,
    liveMediaEnabled: false,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const cleanOnly = process.argv.length === 3 && process.argv[2] === '--clean';
  if (process.argv.length !== 2 && !cleanOnly) {
    console.error(JSON.stringify({ status: 'failed', code: 'APP_DECODER_ARGUMENTS_INVALID' }));
    process.exitCode = 1;
  } else {
    (cleanOnly ? cleanAppDecoder(repoRoot) : stageAppDecoder(repoRoot))
      .then(result => console.log(JSON.stringify(result, null, 2)))
      .catch(error => {
        console.error(JSON.stringify({ status: 'failed', code: /^[A-Z_]+$/.test(error.message) ? error.message : 'APP_DECODER_STAGE_FAILED' }));
        process.exitCode = 1;
      });
  }
}
