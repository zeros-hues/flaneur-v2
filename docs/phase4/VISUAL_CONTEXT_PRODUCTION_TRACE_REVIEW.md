# Production trace and disabled-composition review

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
