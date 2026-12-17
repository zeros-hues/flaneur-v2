# Production trace and disabled-composition review

Gate 3 default-off `/api/media/v1/*` routes wired, 2026-12-15:
- Added pure fail-closed config parser [lib/media/runtime-config.ts](../../lib/media/runtime-config.ts)
  and lazy server composition [lib/media/runtime.ts](../../lib/media/runtime.ts) backed by
  `createOwnerProtectedMedia` + `postgresMediaStore` (zero DB or decoder access when disabled).
- Wired six default-off Node.js routes under `app/api/media/v1/`:
  `POST /register`, `GET|DELETE /intents/[id]`, `PUT /intents/[id]/upload` (`withDecoder: true`,
  `maxDuration = 30`), `GET /intents/[id]/original`, `POST /intents/[id]/withdraw`, and
  `POST /intents/[id]/cancel`. `app/api/capture/v2/route.ts` remains unchanged with no media
  capture window.
- Updated [lib/media/packaging-config.mjs](../../lib/media/packaging-config.mjs) with
  `MEDIA_UPLOAD_ROUTE = '/api/media/v1/intents/[id]/upload'` and picomatch-escaped
  `routeTraceGlob(...)`, excluding `./decoder-runtime/**/*` globally while disabled and on
  all five non-upload media routes while staged. Updated
  [verify-app-traces.mjs](../../scripts/visual-context/verify-app-traces.mjs),
  [app-packaging.test.mjs](../../scripts/visual-context/app-packaging.test.mjs), and added
  [media-runtime.test.mjs](../../scripts/visual-context/media-runtime.test.mjs).

Default-off production packaging boundary implemented, 2026-12-14:
- Added shared build config [lib/media/packaging-config.mjs](../../lib/media/packaging-config.mjs)
  and root [next.config.mjs](../../next.config.mjs), defaulting `FLANEUR_STAGE_MEDIA_DECODER`
  to off so ordinary builds trace zero decoder assets while excluding `.env*`, `docs/`,
  `design-reference/`, `extension/`, `scripts/`, and `.github/` globally.
- Added anchored root [.vercelignore](../../.vercelignore) (`/node_modules/`, `/.next/`,
  `/.git/`) and ignored `decoder-runtime/` in [.gitignore](../../.gitignore).
- Added opt-in decoder staging ([stage-app-decoder.mjs](../../scripts/visual-context/stage-app-decoder.mjs),
  `npm run media:stage-app`) and fail-closed `.next/server` trace verification
  ([verify-app-traces.mjs](../../scripts/visual-context/verify-app-traces.mjs),
  `npm run media:verify-traces`), plus [app-packaging.test.mjs](../../scripts/visual-context/app-packaging.test.mjs).
- Verified locally: full `npm run build` with `next.config.mjs` succeeds across all 37
  routes; `npm run media:verify-traces` verifies all `37` `.nft.json` files (`24` API
  routes, `3,978` trace entries) with `0` `.env`, escaping, missing, `lib/media`, or
  `decoder-runtime` entries; `npm run media:validate-deployment` reuses the same
  `buildNextMediaConfig` helper and passes `5/5` checks (`228/228` raw traced/deployed
  files, `0` excluded project/private files).
- Live media routes, capture enrollment window, permanent media DDL (`snapshot_media_v1.sql`),
  and shipping extension media acquisition remain disabled/unconnected.

2026-11-13. This review follows the successful isolated Vercel decoder probe.
It is read-only with respect to the application, database, providers, and
deployments. It does not activate selected-image capture.

## Current application boundary

The live capture route constructs `postgresCaptureStore` with its receipt-window
callback and does not supply a media enrollment window. No application API route
imports the prepared media composition. The owner-protected composition and its
capture/owner enablement callbacks remain unregistered and default off. The
application's `vercel.json` selects Next.js; no production build hook stages the
decoder package or applies `decoderDeploymentFiles`.

The existing local `.next/server` build, dated 2026-11-12 21:42 India time, was
inspected by parsing its route trace metadata without reading traced file contents.
Across 37 `.nft.json` files, there were zero paths outside the repository, zero
entries named as `.env` files, zero missing traced paths, zero paths under
`lib/media`, and zero decoder-runtime paths. These are entry counts, not unique
files. This is a snapshot of a local Windows build, not the current Vercel output;
it does not inspect every possible deployment artifact or prove that a future
media-enabled route will have safe tracing.

## Decision

The hosted synthetic probe verifies that the decoder can run on Vercel, but its
fixture root intentionally contained only reviewed synthetic files. Its build
warned that dynamic filesystem access traces the whole project. The application
does not yet have the corresponding route or packaging hook, so its existing traces
cannot qualify the media-enabled deployment. The explicit manifest used in the
earlier isolated lab is also not enforced by Vercel or by the production build.

The next implementation slice should prepare a default-off, production-shaped
packaging boundary and test it in an isolated synthetic app: stage the target
artifact on Linux; constrain the route trace to a reviewed runtime asset set; and
fail the build if required files are missing or unrelated source/private sentinels
are included. Test a disabled control route and relocated execution. Verify how
the actual Vercel output applies the boundary before connecting a live route.
Do not interpret a local filtered copy as enforcement on Vercel. Real acquisition,
permanent media DDL, live enrollment, and historical backfill remain separate.
