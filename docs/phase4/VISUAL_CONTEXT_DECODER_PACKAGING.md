# Isolated native decoder packaging

Follow-up: [compiled-route deployment trace validation](VISUAL_CONTEXT_DEPLOYMENT_TRACE.md)
passes locally using an explicit deployment manifest. Default Windows Turbopack's
raw trace included an unrelated sentinel, so production/Vercel packaging remains
a separate gate alongside target Linux runtime execution.

2026-11-09. Local artifact preparation and relocation validation complete.
Live media remains disabled; the package is not wired into an app route.

Sharp **0.35.4**, already installed and used by the decoder, is now an exact direct
production dependency. The lockfile retains the existing versions and integrity
entries; its required dependency flags were reconciled offline. No package upgrade
or install script ran. This establishes a reproducible dependency requirement; it
does not certify the dependency against every possible native-image exploit.

`npm run media:package` stages a new, non-overwriting artifact under ignored
`node_modules/.cache/flaneur/decoder-packages/`. The build-time script copies only:

- The original worker and byte validator, with their relative module relationship intact.
- Sharp's installed required dependency closure and the selected native binding/
  libvips package for the current platform/architecture/libc. Package licenses remain.
- A standalone package manifest and SHA-256 inventory of every copied file.

It checks installed versions against the lockfile, rejects symlinked source assets
and conflicting dependency versions, and limits inventory count/size. There is no
installer, environment-file loader, native parent import, URL fetch or app startup
in the packaging command. An unsuccessful stage may leave an incomplete unique
directory; it must not be promoted. Existing output directories are never replaced.

`lib/media/decoder-package.ts` provides an unconnected asynchronous factory. A
trusted deployment caller supplies a package-root file URL and the expected manifest
digest. It checks the target platform, architecture, libc and Node ABI, every asset's
size/hash, the complete inventory, and unsafe paths/symlinks before constructing the
existing process decoder with an absolute worker URL. There is no reliance on the
parent bundle's `import.meta.url`, working directory or an implicit Sharp dependency
from Next. Hashes are deployment integrity checks, not signatures or protection
against a compromised build. Keep the verified deployment directory immutable;
verification is done once at factory creation, not before every spawn.

The runtime runner's existing limits remain: bounded bytes/output, five-second
maximum deadline, process-close fencing, stripped child environment and module-wide
single flight. Sampled RSS is **not** a hard OS memory limit or security sandbox.
Copying dependencies does not resolve fleet-wide concurrency or native exploit risk.

Validation:

- **Nine package tests pass**. The artifact is moved to a temporary directory outside
  the repository before actual PNG/progressive JPEG child decoding, so it cannot
  resolve missing native packages from the repository's ancestor `node_modules`.
- Tampered/missing worker or native assets, unexpected inventory, wrong manifest,
  platform/ABI mismatch and traversal entries fail closed. Existing destinations
  are preserved. MIME/container rejection and tiny sampled-memory budget still work.
- A generated 16-million-pixel PNG (224,440 encoded bytes) validates from the
  relocated package: sampled peak RSS 137,048,064 bytes and about 185 ms in the recorded
  run. This is one local synthetic measurement, not a deployment worst-case bound.
- **614 scoped Node tests, both typechecks and the production Next build pass.**
- Restricted execution could not run the temporary native child; the same isolated
  test passed with process execution permission. No security checks were bypassed.

The local Windows x64 artifact has 125 inventoried files, 20,574,308 bytes, with manifest
SHA-256 `d4faa1a5620f6ad04cf26934b1f58598593b73d0a2dfde76a9dd8c548eca7098`.
Native binaries stay in ignored generated output; only [metadata](fixtures/decoder-package-win32-v1.json)
is recorded in the repository. The original Chrome suites were not rerun because
this slice changed no browser code or driver.

## Deployment gate still open

The artifact is target-specific. Do not copy this Windows artifact to Linux/Vercel.
Build it from a locked install with optional native dependencies on the chosen
target OS/architecture/libc and Node ABI, then run the relocation/decode checks there.
The packager can run with production dependencies; its source code is build tooling.

Next's installed output-tracing guide explains that dynamic filesystem assets may
need explicit `outputFileTracingIncludes`. Pinning Sharp or passing an absolute
worker URL does not make the separate worker/artifact trace itself. This slice
adds no production Next configuration or media routes, and a successful app build
does not establish that an unreferenced decoder artifact is included in deployment.

Before activation, stage the target artifact at a stable private deployment path,
explicitly include that narrow subtree for the eventual Node media-upload route,
and supply its trusted root/digest during server composition. Do not use `public/`,
caller-supplied file paths or a broad repository tracing glob. Inspect the resulting
route trace and run a child-decode smoke check from the deployed layout. Verify the
chosen platform supports child-process execution, native libraries and the required
wall/memory budgets. An Edge runtime is not a target for this runner.

Next step: prepare and validate that deployment layout/trace using synthetic inputs.
Linux/runtime smoke validation, real CDN acquisition, production gesture wiring,
route/enrollment composition, permanent media schema approval and a controlled
real-image acceptance remain separate gates. No new Save was requested, no SQL or
providers were invoked, and no package/route/flag was deployed or enabled.
