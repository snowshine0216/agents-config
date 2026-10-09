# Scoped final Standards re-review

**Verdict: one important failure-handling finding; previous minor finding addressed.**

Reviewed only the two new scripts, five literal fixtures, implementation report/actual discovery receipt, and corrected test command from the final fix wave. No reported test or live probe was rerun.

**Important — new restoration CLI loses the established sanitized JSON failure boundary.** In `scripts/verify-legacy-restore.py:88-105`, `restore_original` calls the snapshot helper's low-level methods and iterates gzip/tar directly; it does not use the helper's `_restore_archive_and_check` decoding boundary. `main` at lines 255–258 omits `EOFError` and `zlib.error`, so truncated/malformed gzip data whose manifest digest matches can escape with a traceback and no JSON receipt. This recreates the concrete truncation failure previously fixed in the snapshot verifier. Additionally, line 258 includes raw `str(error)` in the receipt. A missing runtime backup raises `FileNotFoundError` containing its source path, so manifest-controlled filenames are emitted rather than sanitized; the new missing-backup test expects that raw exception at helper level but does not check CLI output. Convert archive decoding failures and OS/schema failures to stable, content-free issue codes at the CLI boundary. Add narrow CLI regression coverage for those two failure shapes.

**Addressed:** `docs/agents/worktree-ownership.md:34` now discovers `tests/matt-workflows` explicitly, correcting the prior zero-test command. The fresh review-fix worker instruction at line 36 also describes a supported continuation after a ready worker is frozen.

Successful-path structure is focused and readable. The two recovery namespaces are accurately distinguished, temporary copies are scoped with `TemporaryDirectory`, and the actual catalog receipt binds the expected two restored source paths and absent `implement-spec`. Historical broken links/health remain disclosed rather than silently repaired. This review does not assess acceptance-scope completeness or certify the legacy workflow's historical failures.

## Final error-boundary fix recheck

**Verdict: PASS for the reported finding; no remaining blocking or important finding in this scoped change.**

The new CLI boundary explicitly catches `EOFError`, `zlib.error`, and tar decoding errors, and converts decoding, I/O, validation, unexpected failures, and receipt-write failures to fixed issue codes. It no longer copies exception text into failure receipts. The two added subprocess fixtures exercise a half-truncated archive with its manifest digest recomputed and a secret-marked missing path; they assert nonzero exit, matching stdout/file JSON, the expected issue code, and no traceback or marker leakage. The implementation report records both tests RED before the fix and the final 7/7 GREEN result, followed by the actual archive and catalog checks. I inspected the updated code/tests/report without rerunning them.

This recheck concerns only the restoration draft. Concurrent adoption/commit-recovery changes in the shared ownership helper were neither reviewed nor modified.
