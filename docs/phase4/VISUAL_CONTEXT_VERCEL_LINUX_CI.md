# Synthetic Vercel-output Linux CI preparation

Passing Linux CI verification, 2026-12-14: after publishing commit
`48f3bf4563f7c318db6933840f79d2aeace5d9a4` on isolated branch
`codex/media-vercel-output-20261113` (following diagnostic run
[49336936138](https://github.com/zeros-hues/flaneur-v2/actions/runs/49336936138)
which caught unanchored `node_modules/` colliding with nested
`decoder-runtime/package/node_modules/`),
[Linux run 49338661902](https://github.com/zeros-hues/flaneur-v2/actions/runs/49338661902)
completed with **conclusion `success`** on Ubuntu 24.04 / Node `22.23.5` and **zero**
deployment records for the commit:
- All 12 verifier/layout/links tests passed (`12/12`).
- Default `vercel build --prod` (`nested`): `2` function dirs, `68` materialized files,
  `15` in-output symlinks, `packagingMode: "filePathMap"`, `290` `filePathMap` entries,
  `130` `filePathMapDecoderAssets`, `0` missing, `0` outside, `0` `.env` files,
  `probeRouteFound: true`, `vercelIgnoreDecoderCollision: false`.
- Standalone `vercel build --prod --standalone` (`control`): `2` function dirs, `522`
  unique materialized files, `15` in-output symlinks, `130` materialized `decoderAssets`,
  `0` `.env` files, `0` escaping/missing links.
This closes the synthetic Linux Vercel Build Output API layout check. Real application
route wiring, production output-gate enforcement, permanent media DDL, and live media
activation remain separate and off.

Root cause resolved locally, 2026-12-14: inspecting cached `@vercel/cli-support@65.15.0`
(`writeLambda` / `filesWithoutFsRefs2`) established why the 2026-11-13 Linux runs
(`43351078626` and `43350656807`) showed only `___next_launcher.cjs`, `.vc-config.json`,
and three `.next` manifests in `api/probe.func` while the route trace listed 135 existing
`decoder-runtime` paths:
1. Both builds in the published `9f70ea5` workflow ran `vercel build --prod` without
   `--standalone`. By default (`standalone = false`), Vercel CLI writes only `FileBlob`
   entries into `.func/` and stores every `FileFsRef` (compiled route, `node_modules`,
   and traced `decoder-runtime` files) by reference inside `.vc-config.json`'s `filePathMap`.
2. In `buildFileTree2` (`vercel deploy --prebuilt`), `.vercelignore` excludes non-exempt
   `filePathMap` entries (only `node_modules`, `.next`, `.yarn/cache`, `.pnp*`, `.venv`,
   `venv`, `__pycache__`, and `/target` are exempt). Previously `prepare-vercel-smoke.mjs`
   ignored `decoder-runtime/` in `.vercelignore`, which would drop traced decoder assets
   on prebuilt deploys.
3. Next.js `outputFileTracingExcludes` was previously unset, leaving project source/private
   files in the raw `.nft.json` trace.

Local fixes implemented and verified: `inspect-vercel-layout.mjs`, `vercel-output-gate.mjs`,
and `inspect-vercel-linux-output.mjs` now inspect and fail-closed verify both materialized
(`--standalone`) and `filePathMap` entries plus `.vercelignore` collisions;
`prepare-vercel-smoke.mjs` removes `decoder-runtime/` from `.vercelignore` and adds
`outputFileTracingExcludes`; `decoder-deployment.mjs` now enforces `outputFileTracingExcludes`
and passes `assertDecoderDeploymentTrace` on the raw unfiltered Next.js 16.3.6 Turbopack
route trace (`228` traced / `228` deployed, `0` excluded project/private files, 5/5 checks).
Linux Actions CI has not yet been republished or rerun with these updates; live app routes,
permanent media DDL, and deployment activation remain off.

Paired build-context result, 2026-11-13: owner approved the four-file update at
commit `9f70ea590e1804d858a77daeff78bd00db8b6524`. Exactly the approved files
changed, main remained `fcfcbdf8ae5037e02ac4e94e321272bdc4de6683`, and there
were zero deployment records for the commit. The [Linux run](https://github.com/zeros-hues/flaneur-v2/actions/runs/43351078626)
passed ten tests, built both synthetic fixtures without credentials, and completed
the comparison. The job overall failed at the intentionally retained output gate.

Both the nested and temporary-directory control reported identical aggregates:
two function directories, 68 unique regular files, 15 in-output symlinks, zero
escaping/missing links, zero `.env`-named files, and zero resolved decoder-runtime
files. Each Next route trace listed 135 decoder-runtime paths, all present inside
its project. Both probe configurations reported runtime `nodejs22.x`, handler
`___next_launcher.cjs` and launcher type `Nodejs`. In this test, placing the
project inside `node_modules/.cache` did not explain the missing function assets.
This is not evidence that the route runs or that Vercel's hosted deployment has
the same output. Next inspect Vercel's local build implementation and output
packaging semantics to determine why trace entries are absent from the function;
do not approve a production gate based on these identical incomplete outputs.

Build-context comparison prepared, 2026-11-13: the current Linux fixture resides
under `node_modules/.cache`, unlike the separately hosted successful fixture's
remote project root. That location is a hypothesis, not an established cause of
the incomplete output. The installed Vercel builder code selects Next trace entries
relative to a base directory, so a paired build in the runner's temporary directory
is a useful control. The proposed job builds the same generated synthetic project
in both locations using dummy settings and no credentials, then prints synthetic
output layout, trace counts, and allowlisted function config fields for comparison.
It does not deploy either build or pass a release gate.

Ten local synthetic tests passed; the comparison has not run on Linux. Four source
and workflow files totalling 7,726 bytes are prepared and individually hashed in
ignored `node_modules/.cache/flaneur/vercel-context-publication.json`. They are
not published. This public CI log can contain generated fixture filenames and
restricted function-config metadata but no environment values or real captures.

Function-layout rerun, 2026-11-13: owner approved commit
`2ac2fb9ddab469d17ed032c1cbb84c080dd8d8a7`. GitHub comparison showed exactly
the four approved files; main stayed `fcfcbdf8ae5037e02ac4e94e321272bdc4de6683`
and there were zero deployment records for the commit. The
[Linux job](https://github.com/zeros-hues/flaneur-v2/actions/runs/43350656807)
passed ten synthetic tests and completed Vercel's local build, then failed the
output check. The synthetic probe's Next trace listed 135 decoder-runtime paths;
all existed, and none of its trace paths resolved outside the synthetic project.
The visible `api/probe.func` layout contained the launcher, `.vc-config.json`,
and three `.next` manifest files; the inventory did not find the compiled route
or decoder-runtime paths in that function. The inspection lists symlinks without
following them in its layout list, while the separate containment traversal found
15 links all pointing inside output. It does not prove the function is executable
or identify why the locally generated Vercel output differs from the trace.

The local Vercel Build Output API result is not the independently hosted probe,
which previously decoded synthetic images successfully. Do not generalize this
diagnostic to production or claim the hosted result validates this generated
output. Next investigate the generated function configuration, launcher and build
context as metadata only, and verify whether these functions depend on files or
an archive not covered by the current inventory. No release gate passed.

Function-layout diagnostic prepared, 2026-11-13: the preceding build log shows
128 decoder artifact files staged before Next ran, while final output inspection
found no resolved `decoder-runtime` paths. A four-file synthetic update lists
only generated function-relative filenames/types and route-trace asset counts;
it does not read or print their contents and omits `.env`-named paths. Ten local
synthetic tests pass. The exact 6,735-byte update and hashes are recorded in
ignored `node_modules/.cache/flaneur/vercel-layout-publication.json`; it has not
been published or run. Any output list describes generated synthetic files in a
public CI log, not owner data. The release gate and production routing stay off.

Bounded link rerun, 2026-11-13: owner approved four files at commit
`9106eea5c785fbcb6109e95e5f8b395f5326fe0f`; GitHub comparison confirmed exactly
those four files, main remained `fcfcbdf8ae5037e02ac4e94e321272bdc4de6683`,
and no deployment was recorded. [Linux run](https://github.com/zeros-hues/flaneur-v2/actions/runs/43350219190)
passed the nine synthetic tests and credential-free Vercel build, but failed the
output check. Traversal reported two function directories, 68 unique regular
files and 15 links, all resolving within generated `.vercel/output`, with no
missing links, escaping links, or `.env`-named files. No traversed file's resolved
path contained a `decoder-runtime` directory. The count checks that namespace,
not decoder content under renamed paths; actual probe-function membership and
runtime behavior of this locally generated output remain unverified. It is not
equivalent to the earlier separately hosted synthetic runtime success. The next
diagnostic should inspect reviewed synthetic function path/layout metadata and
identify why the staged decoder namespace is not represented in this output.
No production release or media gate passed.

Link-inspection follow-up, prepared 2026-11-13: four synthetic tests and the
five existing output-gate tests pass locally. The new aggregate-only inspector
resolves links only inside `.vercel/output`, counts but never follows outside or
missing links, avoids revisiting directories/cycles, and counts `.env`-named
files and decoder assets without reading file contents. Any outside/missing link,
environment sentinel, or missing decoder asset fails the exploratory job. It
does not establish a reviewed allowlist or release qualification. Its output
scope is the whole generated output, so a decoder-asset count alone does not
prove the probe function itself contains the assets.

A four-file, 7,600-byte CI update is staged locally, with hashes in ignored
`node_modules/.cache/flaneur/vercel-links-publication.json`. It adds the inspector
and its test, updates the CI inventory script and runs both test files. It contains
no environment values, captured data, provider calls or real images. It is not
published or run on Linux yet; a new public branch update requires owner approval.

Diagnostic rerun, 2026-11-13: owner approved the one-file change at commit
`34d9aedd0d7e751cd2603c10d8e24bc3e306230a`. GitHub confirmed the commit changed
only the intended synthetic inspector, main remained
`fcfcbdf8ae5037e02ac4e94e321272bdc4de6683`, and no deployment was recorded.
[Run 43349666285](https://github.com/zeros-hues/flaneur-v2/actions/runs/43349666285)
passed the Linux synthetic verifier tests and credential-free Vercel build, but
the inspection still failed. Its counts were: two function directories, 40
regular files, 15 symlinks, zero `.env`-named regular files, and zero decoder
assets among the paths it traversed. The inspection deliberately skipped every
symlink, so zero decoder assets does not establish that they are absent from the
actual resolved output. The `.env` count likewise covers traversed regular
files only. The next diagnostic must inspect link targets with containment checks
and determine the probe function's actual files before making a packaging claim.
The strict synthetic verifier currently rejects symlinks; this is a compatibility
question to resolve rather than evidence that the final output is safe. No release
gate was passed, no real captures or credentials were used, and no deployment ran.

Run update, 2026-11-13: owner approved the 55-file payload and it was published
on the isolated branch at commit `726736d0627d40801bf188ce19b2cfe7f14a46b7`.
All 55 Git blobs matched the reviewed payload; main remained at
`fcfcbdf8ae5037e02ac4e94e321272bdc4de6683` and GitHub showed zero deployment
records for the commit. [Linux run](https://github.com/zeros-hues/flaneur-v2/actions/runs/43349441913)
passed the five verifier tests and completed `vercel build` without credentials.
The subsequent output inventory step failed `OUTPUT_INSPECTION_FAILED`. Its
current error does not identify whether the function count, decoder asset count,
or `.env` count triggered the failure, so no cause or output safety conclusion
is claimed. Overall job failed; no output-gate qualification was achieved.

A one-file local diagnostic change moves the synthetic aggregate counts before
the failure condition. It prints no file contents or credential values; its
SHA-256 is `0615fef55c3755c2f7f59138de0797a4ecacb21b25c3819aa6e9ff4c702cbd5b`
and its size is 1,634 bytes. It has not been published or run on Linux. Updating
the approved public branch would trigger a new job and requires approval for this
changed payload. The path inventory and actual final-file enforcement remain open.

2026-11-13. Prepared locally; no new branch, workflow run, or deployment exists.
The owner selected Linux GitHub Actions after Windows denied symlink creation.
The intended public branch is `codex/media-vercel-output-20261113` in
`zeros-hues/flaneur-v2`. Its exact 55-file payload and SHA-256 values are in the
ignored `node_modules/.cache/flaneur/vercel-linux-publication-current.json`.
The branch configuration disables Vercel Git deployment for that branch. Main
is not modified. The payload reuses the previously published synthetic Linux
qualification sources and adds the output gate, its tests, the synthetic smoke
generator, Linux helpers and workflow. It contains no owner captures, database
data, environment files, or account credentials.

The push-triggered Ubuntu 24.04/Node 22 job runs five output-gate tests, creates
generated images and dummy local Vercel project settings, and attempts a local
Vercel Build Output API build. The job receives no Vercel token, application
settings, database connection, or model-provider credentials. It downloads the
exact Vercel CLI version 65.15.0 through npm; its transitive CLI dependencies
are resolved by npm and are not pinned by this payload's lockfile. No deployment
command runs. If Vercel requires real account access despite the synthetic local
settings, the job fails; it must not be called a successful output check.

On success, the workflow records aggregate counts of output functions, files,
links, `.env`-named files and decoder assets only. It does not create or approve
an independent per-file manifest, invoke the verifier on a final approved
function, or pass a release gate. The next step after a successful exploratory
run is to obtain and review a safe per-file inventory before deciding how to
enforce that gate. Locally, all five synthetic verifier tests pass, the helper
scripts parse, the required decoder sources are present, and the public repo and
absence of the proposed branch were checked. The workflow has not yet been
executed, and fake local Vercel settings are not proven sufficient.

Publishing requires separate owner approval because this is a new public source
payload and automatically triggers the Linux job. `publish-vercel-linux.mjs`
checks the expected file count, total size, every file hash, branch absence and
main before creating that branch. Existing app deployments and database remain
untouched by this preparation.
