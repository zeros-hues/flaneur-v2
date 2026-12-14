// Shared build-time packaging configuration for Next.js tracing boundaries.
// Pure ESM so next.config.mjs and verification scripts share one source of truth.
// Default-off: live media routes remain unregistered and disabled.

export const MEDIA_UPLOAD_ROUTE = '/api/media/v1/upload';
export const MEDIA_STAGE_ENV = 'FLANEUR_STAGE_MEDIA_DECODER';
export const DECODER_RUNTIME_DIR = 'decoder-runtime';
export const DECODER_PACKAGE_SUBDIR = 'decoder-runtime/package';
export const DECODER_BINDING_FILE = 'decoder-runtime/binding.json';

export const GLOBAL_TRACE_EXCLUDES = Object.freeze([
  './.env*',
  './.git/**/*',
  './.github/**/*',
  './docs/**/*',
  './design-reference/**/*',
  './extension/**/*',
  './scripts/**/*',
]);

export const MEDIA_ROUTE_TRACE_EXCLUDES = Object.freeze([
  ...GLOBAL_TRACE_EXCLUDES,
  './private/**/*',
  './app/**/*',
  './components/**/*',
  './lib/**/*',
  './db/**/*',
  './public/**/*',
  './decoder-parent.mjs',
  './build-smoke.mjs',
  './next.config.mjs',
  './drizzle.config.ts',
  './package-lock.json',
  './vercel.json',
  './tsconfig.json',
  './*.md',
]);

export const DECODER_ROUTE_INCLUDES = Object.freeze([
  `./${DECODER_PACKAGE_SUBDIR}/**/*`,
  `./${DECODER_BINDING_FILE}`,
]);

export function mediaStagingEnabled(env = process.env) {
  return env?.[MEDIA_STAGE_ENV] === '1';
}

export function buildNextMediaConfig({
  root = process.cwd(),
  stageMediaDecoder = false,
  mediaRoute = MEDIA_UPLOAD_ROUTE,
  includeBinding = true,
  extraExcludes = [],
} = {}) {
  const excludes = { '/*': [...GLOBAL_TRACE_EXCLUDES] };
  const includes = {};
  if (stageMediaDecoder) {
    includes[mediaRoute] = includeBinding
      ? [...DECODER_ROUTE_INCLUDES]
      : [`./${DECODER_PACKAGE_SUBDIR}/**/*`];
    excludes[mediaRoute] = [...new Set([...MEDIA_ROUTE_TRACE_EXCLUDES, ...extraExcludes])];
  }
  return {
    outputFileTracingRoot: root,
    turbopack: { root },
    outputFileTracingIncludes: includes,
    outputFileTracingExcludes: excludes,
  };
}
