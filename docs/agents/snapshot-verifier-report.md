# Snapshot verifier implementation report

## TDD evidence

- RED: `python3 -m unittest discover -s tests -v` initially failed because `verify-preservation-snapshot.py` did not exist (the CLI returned Python's file-not-found error).
- GREEN: `python3 -m unittest discover -s tests -v` passes all 9 tests.
- Snapshot verification: `python3 verify-preservation-snapshot.py /Users/snow/.agents-archive/2026-10-09-matt-single-route/pre-sync` returned `status: verified`, 338 files, 0 symlinks, and 41 deletions.
- Syntax check: `python3 -m py_compile snapshot_archive.py verify-preservation-snapshot.py tests/test_snapshot_archive.py` succeeded.

## Independent review follow-up

- RED: focused review regressions initially failed for truncated gzip, unchecked sidecar metadata/head identity, and unverifiable symlink mode.
- GREEN: the updated suite passes all 13 tests. It covers a half-truncated gzip archive whose digest was updated, sanitized path-related I/O failures, required metadata inventory and `head` identity, and symlink modes that the platform cannot restore.
- The original archive remains read-only. A temporary copy with `metadataSha256` added for its sidecar files returned `status: verified` with 338 files, 0 symlinks, and 41 deletions.
- Archive hashing, file member verification, restoration, and restored-file verification now use streaming reads; the verifier does not buffer archive payloads or all file contents in memory.
- RED: the next identity fixtures initially passed incorrectly when `cachedOriginMain` disagreed with the origin/main ref, when `head` appeared only on an unrelated ref, and when refs were malformed or ambiguous.
- GREEN: refs are now parsed as exact SHA/ref pairs with duplicate-name rejection. `cachedOriginMain` must match `refs/remotes/origin/main`; `head` must match the `HEAD` and exact branch ref from the unique worktree record whose `worktree` path matches manifest `root`. Duplicate or malformed worktree records fail. All 17 tests pass, and the temporary copy of the original archive still verifies.
- RED/GREEN: a focused fixture with a detached ancillary worktree first failed, then passed after `_parse_worktrees` accepted the porcelain `worktree`/`HEAD`/`detached` form. The manifest-root checkout still must have `worktree`, `HEAD`, and a branch that resolves to manifest `head`; a detached root cannot satisfy the branch binding. Final suite: 18 tests pass; `py_compile` succeeds.
- Final scope-bound review: made the selected checkout branch lookup explicit with `.get()` and a type guard before ref resolution. Added a detached manifest-root fixture that asserts nonzero exit, a sanitized `head identity mismatch` JSON issue, and empty stderr; the detached ancillary fixture remains verified. Focused detached tests pass 2/2, full suite passes 19/19, and `py_compile` succeeds.

## Self-review

- The verifier uses only the Python standard library and manually restores validated members in a temporary directory. It rejects duplicate members, unsupported member types, unsafe paths and symlink targets, and writes below symlink parents.
- The CLI emits JSON with sanitized issue codes and exits nonzero for failed verification. Tests use known literal fixture bytes and check executable modes, links, deletion absence, tampering, malformed manifests, duplicate members, traversal, sidecar integrity, and restoration.
- The implementation and tests are isolated under `/tmp/matt-snapshot-implementation`; the archived snapshot was read only. No Git, index, commit, or push commands were used.
