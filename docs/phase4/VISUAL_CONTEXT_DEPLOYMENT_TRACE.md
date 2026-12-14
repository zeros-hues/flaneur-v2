# Decoder deployment trace and relocated route validation

2026-11-09. Synthetic local deployment preparation complete. Live media remains off.

`npm run media:validate-deployment` generates a separate Next app under ignored
`node_modules/.cache/flaneur/decoder-next-lab-*`. Its only decoder route accepts no
source URL or user image: it decodes two embedded generated PNG/JPEG fixtures through
the existing packaged decoder factory. Production route/configuration files are
not modified. Build/runtime children receive a small OS environment allowlist, not
the application's credentials. The fixture has no font/network/provider integration.

The runner builds with installed Next **16.3.6**, using default **Turbopack**, and
includes the target-specific decoder subtree for the single synthetic route. It
checks all 125 inventoried artifact files plus the manifest appear in the route's
actual `.nft.json`. The control route does not acquire these assets.

## Finding: raw trace is overinclusive on this Windows fixture

The first Webpack comparison included the necessary assets without the unrelated
private sentinel. Default Turbopack also included an unrelated synthetic
`private/unrelated.txt`, as well as source/configuration files. Moving the package
to a dedicated `decoder-runtime/package` namespace did not eliminate that raw
trace entry. A route-specific exclusion did not remove it in the tested Windows
build. A local matcher diagnostic showed different matching for native Windows
paths versus slash-normalized paths; no Next framework patch was attempted.

This observation concerns the generated fixture. No real owner data or credentials
were used in it, and no actual credential leakage was observed. Do not generalize
it into a claim that all Turbopack or Vercel builds leak private files. It does mean
the tested raw trace is insufficient as the deployment allowlist.

`scripts/visual-context/deployment-trace.mjs` now defines an explicit deployment
manifest for this synthetic compiled route. It retains only compiled server files,
traced installed dependencies, necessary package manifests and the exact verified
decoder assets. It excludes project source/private files, rejects unexpected roots
or sibling cache trees, rejects dependency environment files and undeclared artifact
files, and requires every expected asset before copying anything. Artifact assets
live in a dedicated executable namespace, separate from owner-data directories.

The runner verifies source/copy path containment and copies selected files into
an owned temporary deployment outside the repository. A fresh, stripped-environment
Node process loads the compiled route there and calls its generated POST handler.
It can resolve only the copied dependency tree and artifact. Removing the copied
native binary makes a fresh run fail closed; restoring it makes decoding succeed.
The temporary deployment is removed after testing. The ignored fixture retains
`build.log`, the raw Next trace and `deployment-manifest.json` for inspection.

## Results and limits

**Five deployment checks pass**, with default Turbopack: complete asset trace,
explicit-manifest isolation/control route, relocated compiled-route PNG/JPEG decode,
missing-native failure and successful restoration. The final raw trace has 235
unique files; the selected deployment has 228. Seven project files were excluded,
including the one observed private sentinel. Four additional policy regression
tests cover allowlisted files, private/source exclusion, unreviewed paths and missing
assets. **618 scoped Node tests and both typechecks pass.** The generated Next app's
production build passed; the production Flaneur app was not rebuilt in this slice.

Evidence: [final Turbopack metadata](fixtures/decoder-deployment-turbopack-win32-v1.json)
and [earlier Webpack comparison](fixtures/decoder-deployment-webpack-win32-v1.json).
The comparison predates the explicit-manifest/dedicated-namespace correction; it
is retained as diagnostic history. The runner also accepts the single fixed flag
`--webpack` for reproducing a comparison, with no arbitrary paths or environment inputs.

This validates an **explicit synthetic deployment-manifest pipeline**, not default
Vercel packaging. No production build hook consumes the new policy yet. The runtime
smoke test calls the compiled route's userland function; it does not certify a hosted
HTTP adapter, authentication integration, a running standalone Next server or Vercel
child-process permissions/budgets. It exercises the real decoder child on **Windows
x64 / Node 20.16.0**, not Linux. This machine has neither a usable Docker runtime nor
installed WSL; neither was installed or changed.

Before release, build and verify the artifact on the actual Linux/runtime target,
inspect that target's traces, and validate the chosen hosting adapter's artifact
packaging. Either enforce an equivalent reviewed manifest in that deployment path
or demonstrate its raw trace already satisfies the same boundaries. Do not copy
the Windows native artifact to Linux or silently claim the local projection is
active on Vercel. Provider-free synthetic child decoding must pass in the actual
target's deployment layout before live enrollment.

Next: target Linux/runtime validation and review of final disabled server composition.
Production sender/gesture routing and real CDN acquisition, permanent media schema
approval, route/enrollment activation and controlled real-image acceptance remain
open. No real Saves, SQL, providers, ranking changes or external deployment occurred.
