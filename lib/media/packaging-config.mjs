// Shared build-time packaging configuration for Next.js tracing boundaries.
// Pure ESM so next.config.mjs and verification scripts share one source of truth.
// Default-off: /api/media/v1/* routes fail closed unless explicitly configured;
// decoder-runtime assets are traced ONLY into the upload route when opted in.

export const MEDIA_UPLOAD_ROUTE = '/api/media/v1/intents/[id]/upload';
export const MEDIA_NON_UPLOAD_ROUTES = Object.freeze([
  '/api/media/v1/register',
  '/api/media/v1/intents/[id]',
  '/api/media/v1/intents/[id]/original',
  '/api/media/v1/intents/[id]/withdraw',
  '/api/media/v1/intents/[id]/cancel',
  '/api/media/v1/snapshots/[snapshotId]',
]);
export const MEDIA_STAGE_ENV = 'FLANEUR_STAGE_MEDIA_DECODER';
export const DECODER_RUNTIME_DIR = 'decoder-runtime';
export const DECODER_PACKAGE_SUBDIR = 'decoder-runtime/package';
export const DECODER_BINDING_FILE = 'decoder-runtime/binding.json';

/** Escapes Next.js dynamic route brackets for picomatch outputFileTracing keys. */
export function routeTraceGlob(route) {
  return String(route).replace(/([[\]])/g, '\\$1');
}

export const MEDIA_UPLOAD_ROUTE_GLOB = routeTraceGlob(MEDIA_UPLOAD_ROUTE);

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
  './*.tsbuildinfo',
  './next-env.d.ts',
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
  const uploadGlob = routeTraceGlob(mediaRoute);
  const excludes = {
    '/*': stageMediaDecoder
      ? [...GLOBAL_TRACE_EXCLUDES]
      : [...GLOBAL_TRACE_EXCLUDES, `./${DECODER_RUNTIME_DIR}/**/*`],
  };
  const includes = {};

  if (mediaRoute === MEDIA_UPLOAD_ROUTE) {
    const nonUploadExcludes = [...MEDIA_ROUTE_TRACE_EXCLUDES, `./${DECODER_RUNTIME_DIR}/**/*`];
    for (const route of MEDIA_NON_UPLOAD_ROUTES) {
      excludes[routeTraceGlob(route)] = nonUploadExcludes;
    }
    excludes[uploadGlob] = stageMediaDecoder
      ? [...new Set([...MEDIA_ROUTE_TRACE_EXCLUDES, ...extraExcludes])]
      : [...new Set([...MEDIA_ROUTE_TRACE_EXCLUDES, `./${DECODER_RUNTIME_DIR}/**/*`, ...extraExcludes])];
  } else if (stageMediaDecoder) {
    excludes[uploadGlob] = [...new Set([...MEDIA_ROUTE_TRACE_EXCLUDES, ...extraExcludes])];
  }

  if (stageMediaDecoder) {
    includes[uploadGlob] = includeBinding
      ? [...DECODER_ROUTE_INCLUDES]
      : [`./${DECODER_PACKAGE_SUBDIR}/**/*`];
  }

  return {
    outputFileTracingRoot: root,
    turbopack: { root },
    outputFileTracingIncludes: includes,
    outputFileTracingExcludes: excludes,
  };
}
