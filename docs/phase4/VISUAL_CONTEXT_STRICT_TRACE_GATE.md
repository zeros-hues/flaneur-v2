# Strict decoder trace gate: synthetic preparation

2026-11-13. A default-off strict trace assertion has been added to the existing
synthetic decoder deployment policy. It rejects any traced project source or
private file that the previous projection would exclude, rejects unreviewed paths
and undeclared artifact files, and requires all declared decoder assets. It returns
the reviewed set only when the supplied trace already conforms; filtering a trace
does not make the original safe for a hosting adapter.

Six focused policy tests pass. The existing isolated Next/Turbopack validator now
checks that a synthetic private sentinel is rejected, that its observed raw trace
is rejected when it contains excluded files, and that its explicit projected set
passes. Five relocation checks pass on Windows/Node 20.16.0, including compiled
PNG/JPEG decoding and failure when the native binary is removed. The raw trace
again contained one synthetic private file and seven excluded project files. The
first restricted run reached trace copying but failed on Windows sandbox access to
the temporary directory; a second run with access to the test-owned temporary
directory passed. No actual application data was used.

This is a **prepared assertion**, not a production build or Vercel enforcement
hook. It uses the existing synthetic policy's path categories, not a complete
inventory of every installed dependency's contents. The relocated test uses an
explicit filtered copy; the raw trace itself did not pass. A future hosting
integration must verify real paths and symlinks and invoke an appropriate strict
gate on the final files actually shipped by the hosting adapter, failing the build
before release. It must separately demonstrate target Linux artifact staging,
the production-shaped route, disabled control and deployment behavior. The earlier
isolated Vercel runtime result does not establish that this new gate runs there.
No application route, live feature, database, provider or deployment changed.
