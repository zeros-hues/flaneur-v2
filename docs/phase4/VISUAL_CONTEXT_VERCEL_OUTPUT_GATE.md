# Synthetic Vercel function output gate

Update, 2026-11-13: the owner separately approved retrieval of settings for the
isolated test project and a local Vercel build. The CLI downloaded that project's
settings and a local environment file, but its builder installation failed with
Windows `EPERM` while creating symbolic links. No `.vercel/output` was produced.
The downloaded environment file was removed without displaying its contents;
the isolated project's local link/settings remain in its ignored fixture. No
deployment was made. A Linux builder or Windows symlink capability is needed to
continue this specific local build; a local Windows build would still not certify
Linux native binaries.

The symlink rejection test was changed to use a test-owned Windows junction (and
removes the junction before fixture cleanup). All **five** offline filesystem
tests now pass, including link rejection. Actual Vercel-generated output and the
deployment enforcement hook remain unverified.

2026-11-13. `scripts/visual-context/vercel-output-gate.mjs` prepares an offline,
fail-closed verifier for one `.func` directory, matching Vercel's documented
[Build Output API function layout](https://vercel.com/docs/build-output-api/primitives).
It checks a separately supplied reviewed list of exact paths and SHA-256 hashes,
requires `.vc-config.json`, walks the complete directory, and rejects missing,
unexpected or changed files and symlinks. A manifest generated automatically
from the same unreviewed output would not provide an independent safety boundary.

The original four synthetic filesystem tests passed: accepted exact output, unexpected private
sentinel, missing or modified worker, and invalid manifests. These are generated fixtures,
not Vercel-generated output. The verifier is not integrated into a build or
deployment, and has not been qualified against actual Vercel output or Linux.

Initially, an attempt to run a local `vercel build --prod --yes` for the isolated synthetic
project was rejected by automatic approval review because the command may pull
project environment variables and settings into the workspace without specific
authorization. No local Vercel build or environment retrieval occurred. The
requested execution used the approved isolated project, not Flaneur's application
project, after the owner granted the separate scope described above. The actual hosting-output gate and production deployment remain
unverified. Existing application, database and deployments were not changed.
