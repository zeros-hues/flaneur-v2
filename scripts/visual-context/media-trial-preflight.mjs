// Read-only readiness diagnostic for selected-image preservation gates.
// Never reads .env files, connects to Neon, makes network calls, or prints secrets/URLs.
import { access, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DECODER_BINDING_FILE, DECODER_PACKAGE_SUBDIR } from '../../lib/media/packaging-config.mjs';

const REQUIRED_ROUTES = [
  'app/api/media/v1/register/route.ts',
  'app/api/media/v1/intents/[id]/route.ts',
  'app/api/media/v1/intents/[id]/upload/route.ts',
  'app/api/media/v1/intents/[id]/original/route.ts',
  'app/api/media/v1/intents/[id]/withdraw/route.ts',
  'app/api/media/v1/intents/[id]/cancel/route.ts',
  'app/api/media/v1/snapshots/[snapshotId]/route.ts',
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function countValidOrigins(raw) {
  if (!raw || !raw.trim()) return { valid: true, count: 0 };
  const seen = new Set();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) return { valid: false, count: 0 };
    try {
      const url = new URL(trimmed);
      if (url.protocol !== 'https:' || url.origin !== trimmed || url.username || url.password) {
        return { valid: false, count: 0 };
      }
      seen.add(trimmed);
    } catch {
      return { valid: false, count: 0 };
    }
  }
  return { valid: true, count: seen.size };
}

export async function inspectMediaTrialReadiness({
  repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..'),
  env = process.env,
} = {}) {
  const root = resolve(repoRoot);

  let migration0019Registered = false;
  try {
    const journal = JSON.parse(await readFile(join(root, 'db/migrations/meta/_journal.json'), 'utf8'));
    const entry = journal.entries?.find(item => item.idx === 19 && item.tag === '0019_snapshot_media');
    migration0019Registered = Boolean(entry) && await exists(join(root, 'db/migrations/0019_snapshot_media.sql'));
  } catch {
    migration0019Registered = false;
  }

  const routeChecks = await Promise.all(REQUIRED_ROUTES.map(route => exists(join(root, route))));
  const mediaRoutesRegistered = routeChecks.every(Boolean);

  let captureV2MediaEnrollmentWired = false;
  try {
    const captureRoute = await readFile(join(root, 'app/api/capture/v2/route.ts'), 'utf8');
    captureV2MediaEnrollmentWired = /mediaCaptureWindow|parseMediaCaptureWindow/.test(captureRoute);
  } catch {
    captureV2MediaEnrollmentWired = false;
  }

  let extensionMediaEnabled = false;
  try {
    const bg = await readFile(join(root, 'extension/background.ts'), 'utf8');
    extensionMediaEnabled = /MEDIA_PRESERVATION_ENABLED\s*=\s*true/.test(bg);
  } catch {
    extensionMediaEnabled = false;
  }

  let extensionCdnHostPermissionsCount = 0;
  try {
    const manifest = JSON.parse(await readFile(join(root, 'extension/manifest.json'), 'utf8'));
    extensionCdnHostPermissionsCount = Array.isArray(manifest.host_permissions) ? manifest.host_permissions.length : 0;
  } catch {
    extensionCdnHostPermissionsCount = 0;
  }

  let decoderStaged = false;
  try {
    const binding = JSON.parse(await readFile(join(root, DECODER_BINDING_FILE), 'utf8'));
    const manifestPresent = await exists(join(root, DECODER_PACKAGE_SUBDIR, 'decoder-manifest.json'));
    decoderStaged =
      manifestPresent &&
      binding?.version === 1 &&
      binding?.contract === 'media-decoder-package-v1' &&
      typeof binding?.manifestHash === 'string' &&
      /^[a-f0-9]{64}$/.test(binding.manifestHash);
  } catch {
    decoderStaged = false;
  }

  const enrollmentIdValid = UUID.test((env.MEDIA_PRESERVATION_ENROLLMENT_ID ?? '').trim());
  const origins = countValidOrigins(env.MEDIA_PRESERVATION_ORIGINS);
  const captureEnabled =
    env.MEDIA_PRESERVATION_ENABLED === 'true' && enrollmentIdValid && origins.valid && origins.count > 0;
  const ownerEnabled = env.MEDIA_OWNER_ENABLED === 'true' && enrollmentIdValid;
  const fromMs = Date.parse(env.MEDIA_CAPTURE_ENROLLMENT_FROM ?? '');
  const untilMs = Date.parse(env.MEDIA_CAPTURE_ENROLLMENT_UNTIL ?? '');
  const captureWindowConfigured =
    env.MEDIA_CAPTURE_ENROLLMENT_ENABLED === 'true' &&
    enrollmentIdValid &&
    Boolean((env.MEDIA_CAPTURE_ENROLLMENT_SOURCE_URL ?? '').trim()) &&
    Number.isFinite(fromMs) &&
    Number.isFinite(untilMs) &&
    untilMs > fromMs &&
    untilMs - fromMs <= 30 * 60_000;

  return {
    status: 'ok',
    databaseAccess: false,
    networkCalls: 0,
    gates: {
      migration0019Registered,
      mediaRoutesRegistered,
      mediaRouteCount: routeChecks.filter(Boolean).length,
      captureV2MediaEnrollmentWired,
      extensionMediaEnabled,
      extensionCdnHostPermissionsCount,
      decoderStaged,
    },
    envFlags: {
      captureEnabled,
      ownerEnabled,
      enrollmentIdValid,
      originsValid: origins.valid,
      originsCount: origins.count,
      captureWindowConfigured,
    },
    liveMediaActive:
      migration0019Registered &&
      mediaRoutesRegistered &&
      captureV2MediaEnrollmentWired &&
      extensionMediaEnabled &&
      extensionCdnHostPermissionsCount > 0 &&
      decoderStaged &&
      captureEnabled &&
      captureWindowConfigured,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 2) {
    console.error(JSON.stringify({ status: 'failed', code: 'MEDIA_PREFLIGHT_ARGUMENTS_INVALID' }));
    process.exitCode = 1;
  } else {
    inspectMediaTrialReadiness()
      .then(report => console.log(JSON.stringify(report, null, 2)))
      .catch(() => {
        console.error(JSON.stringify({ status: 'failed', code: 'MEDIA_PREFLIGHT_FAILED' }));
        process.exitCode = 1;
      });
  }
}
