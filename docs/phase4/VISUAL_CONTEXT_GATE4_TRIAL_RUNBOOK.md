# Selected-image preservation: Gate 4 controlled one-save trial runbook

2026-12-15. **Operator runbook only — authorizes nothing by itself.** Live media
preservation, CDN host permissions, fresh capture enrollment, and Neon schema
application each require explicit owner authorization before execution.

## Prerequisites (verify before any live trial)

1. Local verification script passes cleanly:
   ```powershell
   .\scripts\visual-context\verify-local-gates.ps1
   ```
2. Migration `0019_snapshot_media` is applied to Neon dev (`20` ledger entries, `46`
   public tables) and installed-schema rollback validation passes all `83` checks:
   ```powershell
   npm run db:check
   node scripts/database/validate-media.mjs --rollback-sql
   ```
3. `npm run media:preflight` confirms `migration0019Registered: true`,
   `mediaRoutesRegistered: true`, `mediaRouteCount: 7`, and `liveMediaActive: false`
   prior to intentional trial activation.

## Step 1 — Review the exact LinkedIn post & image CDN origin (local inspection only)

1. Choose **one** canonical LinkedIn post permalink:
   `https://www.linkedin.com/feed/update/urn:li:activity:<id>/`
   (no query params, no fragment, no `lnkd.in` short link).
2. In your browser DevTools on that post, inspect the single target `<img>` element's
   `currentSrc` and confirm:
   - Exact `https:` origin (for example `https://media.licdn.com` — never guess from a suffix).
   - Static image (`image/png` or `image/jpeg`, no `srcset`, not inside `<a>` or `<picture>`, not an avatar).
3. Record the exact reviewed origin and canonical permalink for explicit approval.

## Step 2 — Narrow trial activation (explicitly approved slice only)

1. **Server environment (local HTTPS runtime or reviewed preview only — never broad production):**
   - Generate one fresh UUID for `MEDIA_PRESERVATION_ENROLLMENT_ID`.
   - Set a window of **at most 30 minutes** (`MEDIA_CAPTURE_ENROLLMENT_FROM` / `MEDIA_CAPTURE_ENROLLMENT_UNTIL` in ISO-8601 UTC):
     - `MEDIA_PRESERVATION_ENABLED=true`
     - `MEDIA_OWNER_ENABLED=true`
     - `MEDIA_PRESERVATION_ENROLLMENT_ID=<uuid>`
     - `MEDIA_PRESERVATION_ORIGINS=<exact-https-origin>`
     - `MEDIA_CAPTURE_ENROLLMENT_ENABLED=true`
     - `MEDIA_CAPTURE_ENROLLMENT_SOURCE_URL=https://www.linkedin.com/feed/update/urn:li:activity:<id>/`
     - `MEDIA_CAPTURE_ENROLLMENT_FROM=<iso-utc-start>`
     - `MEDIA_CAPTURE_ENROLLMENT_UNTIL=<iso-utc-end>`
   - Wire `() => parseMediaCaptureWindow(process.env)` as the 3rd argument to
     `postgresCaptureStore(...)` in `app/api/capture/v2/route.ts` (strictly default-null
     when env flags are off).
2. **Staged native decoder build:**
   ```powershell
   npm run media:stage-app
   $env:FLANEUR_STAGE_MEDIA_DECODER='1'
   npm run build
   npm run media:verify-traces -- --staged
   ```
3. **Extension trial build (separate reviewed commit only):**
   - Add the **one** exact reviewed HTTPS origin (`<origin>/*`) to `extension/manifest.json`
     and wire the reviewed origin into `extension/background.ts` + `extension/content/post.ts`
     using `createMediaCoordinator` + `createMediaPostCaptureSession`.
   - Rebuild extension (`npm run build:ext`) and load the unpacked `extension/dist` in Chrome.
4. Confirm `npm run media:preflight` reports all gates ready.

## Step 3 — Controlled single-save manual acceptance checklist

1. **One intentional Save:** Right-click the chosen LinkedIn post, select the target
   image, optionally add a note, and click **Save**.
   - Verify text Save succeeds with unchanged V2 envelope/fingerprint and truthful status
     (`Saved to Flaneur. Image queued.`).
2. **Verify preservation & provenance (`/snapshot/[id]`):**
   - Open the new Snapshot page as the authenticated owner.
   - Confirm `<SnapshotMediaInspector>` renders the mounted archival contact print with
     exact dimensions, MIME, byte length, SHA-256 colophon, **redacted origin only**
     (zero signed query tokens), and separated `Selected` / `Registered` / `Acquired` / `Stored` timestamps.
   - Click the print to verify the archival lightbox opens cleanly and `Escape` restores focus.
3. **Verify original byte download:**
   - Click `download original` (`GET /api/media/v1/intents/[id]/original`) and verify the
     downloaded file's SHA-256 matches the colophon digest.
4. **Verify capture kill-switch independence:**
   - Set `MEDIA_PRESERVATION_ENABLED=false` (keeping `MEDIA_OWNER_ENABLED=true`).
   - Confirm `POST /api/media/v1/register` returns `503 media_disabled`, while
     `/snapshot/[id]` inspection and original download still succeed (`200`).
5. **Verify withdrawal & permanent erasure:**
   - Click `withdraw` → confirm state updates to `withdrawn` (`generation: 2`), visual
     print shows softened archival veil, and `download original` remains `200`.
   - Click `erase original` → confirm inline 2-step confirmation focuses `keep` by default →
     click `confirm permanent erasure` → confirm state updates to `erased` (`generation: 3`),
     dignified tombstone plate renders with `sourceOrigin: null`, and `original` returns `410`.
6. **Verify v5 export:**
   - Run read-only local export verification and confirm complete 46-table v5 document
     validates cleanly with tombstone preserved and zero payload rows for the erased intent.

## Step 4 — Post-trial shutdown

- Unset `MEDIA_CAPTURE_ENROLLMENT_ENABLED` and `MEDIA_PRESERVATION_ENABLED`.
- Remove temporary trial flags, clean `decoder-runtime/` (`npm run media:stage-app -- --clean`)
  if returning to default-off builds, and confirm `npm run media:preflight` reports `liveMediaActive: false`.
