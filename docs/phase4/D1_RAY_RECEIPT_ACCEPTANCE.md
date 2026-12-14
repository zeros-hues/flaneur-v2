# D.1 Ray Gunn receipt acceptance preparation

## Accepted fresh receipt, 2026-11-08

Owner reported saved; exact enrolled request aa7d228b-c275-43c2-81a7-139b471aa592
was processed once. Parse/index/enrich all succeeded, stored-vector receipt
verified:true, zero other Snapshot runs. No new owner note, historical replay or
ranking change. Existing Ray Artifact reused; older Snapshot retained. The
one-capture approval is now consumed: do not ask for another Save or renew the
window. [Proof and next decision](D1_VERIFIED_RECEIPT_QUALIFICATION.md).

The following window/preparation sections are history, not current Save instructions.

## Ready for owner Save, 2026-11-08

The owner separately approved the reviewed TLS renewal. The fingerprint-verified
public authority was imported into Cert:\CurrentUser\Root, thumbprint
5D3AFB58450525E6BDF62242CCAE2CD89E6B3856. No machine-wide trust or TLS bypass.
The hidden app-only launcher is running on https://localhost:3443 and normal
Windows certificate-validated health returns HTTP 200/status ok. Extension
dev-dist was rebuilt for this origin; broad worker is paused. No .env edit.

The current one-save window is 2026-11-08T14:20:24.796Z inclusive through
2026-11-08T14:45:24.796Z exclusive (19:50–20:15:24 Asia/Calcutta). Read-only exact
source/enrollment inspection confirms the slot is unused and ready for one Save.
No real provider call or new receipt has been made yet.

November 8 resume: the second November 7 window also expired without an enrolled
or fresh unmarked Ray Save. No localhost listener remained. One stale recorded
PID had been reused by an unrelated process and was left untouched. Existing
approved trust is still valid through November 14; no trust reinstall was needed.
Started a new hidden app-only runtime, verified normal HTTPS 200/ok, and confirmed
the new enrollment is unused. Broad worker remains paused; no .env edits or
provider calls. Existing one-capture approval persists.

The original 11:22–11:47 UTC window expired unused. Read-only inspection also
found zero fresh unmarked Ray captures, so renewing it did not request a second
Save. Only the identity-verified app-only process tree was restarted; trusted
HTTPS health again returned 200/ok, broad worker remains paused. Current helper
PIDs/window metadata are in ray-receipt-runtime.json. Approval was not re-requested.

Reload the existing extension without removing it, refresh the exact approved
post and Save once, with an optional genuine note. Record the confirmation.
Do not retry old queue entries or start the general worker. The operator will
inspect only this window/enrollment, pin the single request UUID in ignored
ray-receipt-request.json, then use the finite request-scoped wrapper. Existing
fresh-source/provider authorization remains valid for that capture only.

If the window expires before the owner saves, inspect the old window for an
accepted capture before restarting with a new window. Never enroll or process
a second fresh Save under the same one-capture approval. Runtime PID/window
metadata and logs are in the ignored calibration cache; guard process identity
before stopping or restarting anything. The earlier preparation notes below
are historical and their pending TLS state is superseded.

2026-11-07. The owner explicitly approved **one fresh Ray Gunn capture**,
including its configured Groq/Gemini processing. Approval does not include old
Snapshots, historical jobs or global ranking changes. No fresh Save has been
requested or processed yet.

Approved source:

https://www.linkedin.com/feed/update/urn:li:activity:7517767556456341505/

## Current preparation

- Port 3443 has no listener; the old app-only PID is no longer running.
- Prior localhost authority expired November 6, 2026.
- A replacement is prepared in a new ignored cache directory, preserving the
  old files. No Windows trust store has been changed.
- Six checks pass on that exact replacement: server is not a CA; localhost,
  127.0.0.1 and ::1 validate; certificates for outside.example and 127.0.0.2 are
  rejected by name constraints. No certificate-verification bypass is proposed.
- An app-only launcher is prepared and syntax-checked. It validates the pinned
  certificate hash, expiry and current-user trust before starting. It creates a
  25-minute one-source window only at startup, rather than letting a window
  expire while awaiting approval. Broad/background worker remains paused.
- The finite operator wrapper uses the cached acceptance settings and requires
  the newly captured request UUID. No .env edits or credentials in logs.

Ignored operator helpers:

    node_modules/.cache/flaneur/real-use-calibration-d1/launch-ray-receipt.mjs
    node_modules/.cache/flaneur/real-use-calibration-d1/run-ray-receipt.mjs

Default launcher invocation is prepared/no startup. Its --run path requires the
pinned public authority to be trusted; it does not install trust itself. No
process/window has started yet, and no real provider has been called.

## Fresh-save enrollment correction

An old device-local outbox entry might arrive during a new server window. The
eligibility check now requires **both** server receipt time and the client's
Save timestamp inside the bounded window. This excludes normally timestamped
older queue entries from consuming the one approved receipt enrollment.

Client time remains explicitly unverified metadata; the gate does not prove
clock accuracy or promote it into a fact. A clock-skewed new Save may fail closed
for receipt enrollment, while ordinary durable capture still preserves it. Do
not compensate by enrolling an older record or automatically replaying content.

The normal one-URL, one-Save graph-locked window, replay identity, old index
fingerprints and Concept enrichment remain unchanged. A regression verifies
that old/missing/invalid client clocks cannot consume the fresh window.

Validation: all 562 tests, application TypeScript, the 75 rollback-only SQL
checks, production build/extension package and whitespace checks pass. Certificate
DER SHA-256 independently matches the pinned review value. No new schema or
permanent notebook change; all SQL fixtures roll back.

## Reviewed replacement certificate

Subject: CN=Flaneur Localhost Development.

Expires: November 14, 2026, 11:13:08 UTC.

Public authority file:

    D:\_my files\Flaneur\flaneur-v2\node_modules\.cache\flaneur\controlled-dev\localhost-tls-receipt-20261107\localhost-ca.cer

SHA-256 of that DER file:

    A44D767780E55AFEEAED74BEEFDAD9D0299F693DB1AE3F94C6C5AF90601ED0A4

Windows thumbprint:

    5D3AFB58450525E6BDF62242CCAE2CD89E6B3856

Critical constraints permit localhost DNS names and exact loopback IPs only,
CA path length zero and TLS-server purpose. Private keys stay in ignored local
cache and are never imported or printed.

## Required next approval: current-user TLS renewal

The [existing TLS procedure](../phase3/LOCAL_CAPTURE_TLS.md) states:

> Expired certificate renewal requires reviewing and trusting the newly generated authority; the launcher never installs trust.

The earlier approval concerned the prior authority. Importing this new public
authority changes Cert:\CurrentUser\Root outside the repository. Obtain approval
for this exact reviewed replacement before importing it. No machine-wide trust
change or certificate-verification bypass is included.

Concrete operation after approval:

```powershell
$receiptCertificate = 'D:\_my files\Flaneur\flaneur-v2\node_modules\.cache\flaneur\controlled-dev\localhost-tls-receipt-20261107\localhost-ca.cer'
if ((Get-FileHash -LiteralPath $receiptCertificate -Algorithm SHA256).Hash -ne 'A44D767780E55AFEEAED74BEEFDAD9D0299F693DB1AE3F94C6C5AF90601ED0A4') {
    throw 'RECEIPT_CERTIFICATE_CHANGED'
}
Import-Certificate -FilePath $receiptCertificate -CertStoreLocation 'Cert:\CurrentUser\Root'
```

## After trust approval

Start only the prepared app-only launcher hidden, verify normal trusted HTTPS
health, and record the newly created window times. Then ask the owner to reload
the existing extension without removing it, confirm old queued work is not being
retried for this test, and Save the exact Ray Gunn post once with an optional
genuine note. Do not ask for a Save before HTTPS/window readiness.

Inspect only the new receipt's metadata to obtain its request UUID. Process that
exact request with the finite wrapper, verify the stored-vector binding, and
record actual outcomes. Do not start capture:dev or a general watch worker, and
do not resend historical source content. Existing fresh-source/provider approval
persists; it must not be requested again merely because TLS preparation paused.

Receipt success remains separate from Recall/Resurface usefulness. Qualification
stays unchanged until strict comparison and the remaining relevance controls pass.
