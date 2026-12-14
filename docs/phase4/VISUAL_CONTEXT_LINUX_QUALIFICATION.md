# Linux qualification passed on isolated GitHub Actions branch

2026-11-12. The Linux execution gate is now validated with synthetic inputs.
[Successful run](https://github.com/zeros-hues/flaneur-v2/actions/runs/43259207533),
[tested source commit](https://github.com/zeros-hues/flaneur-v2/commit/8509c9eef6d48acb8d4ea2fb558a2bdf41a16f64).
This does not certify Vercel's hosting adapter or activate media capture.

The user selected Actions, authenticated GitHub CLI, authorized the required workflow
scope in GitHub's device flow, and explicitly approved public publication of a reviewed
50-file source/configuration payload plus its Linux job. No account token or application
credential was printed, copied into the payload or requested in chat.

Publication used only the approved source closure in `ci/media-qualification`, the
branch-specific workflow, and branch deployment configuration. The payload includes
34 library modules, the required native worker source/tests/tools and locked package
metadata. It excludes local environment files, calibration data, source captures,
database contents and native binaries. All 50 published Git blobs were independently
matched against the reviewed payload bytes after publication.

The isolated branch is `codex/media-linux-qualification-20261112`. Remote `main`
remained at `fcfcbdf8ae5037e02ac4e94e321272bdc4de6683`. No merge or PR was created.
Creating the approved branch triggered its narrowly branch-scoped push workflow;
this avoided registering a new workflow on the default branch merely to dispatch it.
The local manual-workflow template and isolated published workflow are distinct.

The branch's Vercel configuration disables Git deployments for that exact branch,
using the documented [branch deployment setting](https://vercel.com/docs/project-configuration/git-configuration).
GitHub reported zero deployment records for the qualification commit on both checks.
No application deployment was requested or observed; production main/configuration
was not changed. This is not a claim that the Vercel media runtime was tested.

## Executed on Linux

The job used Ubuntu 24.04, Linux x64, **Node 22.23.4 / ABI 127**. Pinned checkout and
setup-node actions ran with read-only contents permissions. Locked installation with
native optional dependencies and install scripts disabled succeeded. The qualification
script then ran its selected **37 synthetic contract tests** (package, composed native
handlers, owner authorization, enrollment model and trace policy) and the **five
generated Next deployment checks**. The actual workflow stages all concluded success.

The Linux report confirms native-contract success and all five deployment checks:
the decoder's complete asset trace, explicit manifest isolation, native PNG/JPEG decode
from a relocated compiled route, missing-native fail-closed behavior and restoration.
The Linux-native artifact manifest hash is
`262d14d069b4cc3950579ce264523adab52b040dbbdef4cd44804c9c483c87ca`.
It is a Linux artifact, not a copy of the previously validated Windows package.

The job summary retains the metadata-only qualification report. Downloaded logs and
publication manifests remain in ignored local cache; [reviewed metadata](fixtures/linux-qualification-github-v1.json)
records the run, commit, target and checks. Generated images were the only image
inputs. No application database, external model provider or real source was used.
The earlier 645-test Windows/full regression, production build and 79 rollback-only
Neon checks were not rerun in CI and remain separate evidence.

## Remaining gates

The completed gate is Linux native execution and the explicit synthetic deployment
pipeline. `vercelValidated` remains false. Actual hosting adapter packaging/child
process behavior and budgets, production route/enrollment controls, shipping extension
gesture/journal/exact-resource acquisition, reviewed image-host permission, permanent
media schema approval and controlled real-image acceptance remain open.

There was no historical processing, ranking change, live media activation, permanent
database change or upload of user memory. The local development working tree and its
pre-existing changes were not committed or pushed wholesale. Only the owner-approved
qualification payload was published on the isolated branch.
