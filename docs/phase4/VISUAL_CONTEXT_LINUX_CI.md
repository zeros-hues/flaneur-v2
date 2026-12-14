# Linux qualification runner preparation

Completed follow-up: [Linux qualification passed](VISUAL_CONTEXT_LINUX_QUALIFICATION.md)
after owner authentication/workflow authorization and explicit public-source approval.
The isolated branch's run passed; default/main unchanged. The preparation notes below
retain their earlier scope and no longer describe the current execution status.

2026-11-12. The user selected GitHub Actions and will authenticate locally.
**No Linux workflow has run yet.** This Windows host has no usable local Linux
runtime, and a network-enabled GitHub CLI check confirms it is not authenticated.
No token, private connection string or credential output was displayed.

Prepared workflow: [media-linux-qualification.yml](../../.github/workflows/media-linux-qualification.yml).
It is local/untracked, not published or registered remotely. It uses only manual
`workflow_dispatch`, Ubuntu 24.04 and Node 22. Checkout and setup-node actions are
pinned to their verified public v6/v7 tag commit hashes. Permissions are `contents:
read`; checkout credential persistence and package-manager caching are disabled.
No application secrets, deployment environment or database settings are supplied.

The job installs locked dependencies with native optional packages and install
scripts disabled, then runs `npm run media:validate-linux`. Success publishes the
metadata-only qualification result in the job summary. Failure prints bounded
tails of synthetic validation logs. There is no deployment, migration, provider
or real-capture step. The runner does not receive local `.env` files.

Local checks confirm manual-only triggering, pinned action references, read-only
permissions, disabled credential persistence and absence of application secret/DB
references or deployment commands. This is static inspection, not a successful
GitHub workflow parse/run or Linux/native-runtime validation. Existing 645-test,
79 rollback-SQL and production-build results remain the last completed checkpoint;
unchanged app/browser/native suites were not repeated for this workflow-only step.

## Required to execute

Authenticate GitHub CLI locally with `gh auth login`, then confirm it is ready.
Keep tokens out of chat. After authentication, inspect the remote repository and
review the exact workflow/source publication scope before any remote writes. The
working tree has many pre-existing changes; the current remote HEAD cannot be
assumed to contain the qualification dependencies.

GitHub documents that a manual-dispatch workflow must exist on the default branch
before it can be triggered. The reviewed workflow and required qualification source
must therefore be published through the repository's review path before dispatch;
merely creating a local YAML file or authenticating is not a completed run.
[GitHub manual-workflow documentation](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).
Check any connected deployment automation before publishing changes. Do not change
the default branch or trigger an app deployment just to bypass this prerequisite.

Once available remotely, dispatch the reviewed revision, inspect the actual run
and its Linux result, and record the run/commit identity. A successful synthetic
Linux job still does not certify Vercel's adapter or activate production media.
No Git commit/push, workflow registration/dispatch, system installation, database
access, source export, provider call or deployment occurred in this preparation.
