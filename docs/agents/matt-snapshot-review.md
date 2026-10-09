# Snapshot verifier review

Scope: `/tmp/matt-snapshot-review.patch`, the snapshot requirements in `/tmp/2026-10-09-matt-single-route-proposal.md`, and `/tmp/matt-snapshot-implementation/report.md`. The original `pre-sync` archive was read only. I did not rerun the implementation's nine tests; I ran three focused disposable fixtures to test suspected gaps.

## Spec compliance — **fail (partial implementation)**

The verifier correctly checks schema 1, unique exact entry shapes, expected member set, regular-file hashes and modes, symlink targets and archive modes, path traversal, and deleted paths. It restores into an actual `TemporaryDirectory` and compares restored files. The reported successful run on the original archive covers 338 files and 41 deletions; that archive contains no symlinks.

1. **High — malformed gzip can bypass the JSON receipt.** The proposal's A1 acceptance says zero mismatches, and the task requires a JSON receipt with nonzero exit on mismatch. `_read_members` catches `EOFError` only around `tarfile.open` (lines 90–93), while `verify_snapshot` omits it from the outer catch (lines 170–179). A disposable archive truncated to 50% of its gzip bytes, with its manifest archive digest updated to match, exited 1 with empty stdout and an `EOFError` traceback on stderr. The verifier must turn read/iteration failures into a content-free failed receipt.

2. **High — reference and metadata inventory is outside verification.** The proposal's A1 pass criterion explicitly includes “reference/metadata inventory.” The original snapshot has `refs.txt`, `worktrees.txt`, `status.txt`, `tracked.patch`, and `initial-verification.json`, but `_load_snapshot` reads only `manifest.json` and `files.tar.gz` (lines 74–85). It also accepts any string for `root`, `head`, and `cachedOriginMain` (lines 41–43) without reconciling those values with the saved refs or initial verification evidence. Those sidecar files can be removed or changed without affecting a `verified` receipt. Either extend A1 to verify a defined, hashed sidecar inventory or explicitly place this check in another blocking acceptance step.

3. **Medium — restored symlink modes are not compared.** The proposal requires preserved modes and symlinks. `_read_members` compares the tar symlink's mode with the manifest (lines 111–115), but `_restore_and_check` creates a symlink without applying its mode and checks only link type and target (lines 147–158). A fixture declaring symlink mode `0o700` returned exit 0 / `verified` although the created symlink had the platform's default mode. Reject a mode that cannot be restored or verify it through a supported platform mechanism. The original archive has zero symlinks, so its successful run does not cover this.

4. **Medium — error receipts may expose manifest path content.** The task requires no secrets in output and the function promises content-free receipts. `issues.append(str(error))` (line 177) copies raw `OSError` messages, including offending paths. A fixture with a path longer than the filesystem component limit returned a failed JSON receipt containing its `SECRET_MARKER_...` filename. Normalize OS errors to fixed issue codes/messages before printing; do not include untrusted paths or payloads.

## Code quality — **needs changes**

1. **High — incomplete exception boundary for archive I/O.** The CLI promises machine-readable failure behavior, but the error boundary does not cover `EOFError` during tar iteration or member reads. The reproduction above shows a traceback reaching stderr. Catch archive decoding failures at the archive boundary and convert them to `SnapshotError` with a stable message.

2. **Medium — the verifier buffers the entire archive and all extracted files.** `_load_snapshot` uses `archive_path.read_bytes()` (line 79); `_read_members` stores every `stream.read()` result in `members` (lines 107–115); the restore pass then reads whole files again (line 162). Memory therefore scales with the compressed archive plus all uncompressed content, and a small highly compressed archive can exhaust memory. The implementation report acknowledges this limit. Streaming hash/copy into the temporary tree would preserve the focused helper structure while bounding memory.

The implementation otherwise uses standard-library modules, small helpers, explicit entry validation, and a safe parent walk before writes. The reviewed diff has no repository integration; it remains under `/tmp/matt-snapshot-implementation`.

## Fix re-review — 2026-10-09

Scope: `/tmp/matt-snapshot-fix-review.patch`, the appended implementation report, and the original archive's `restore-verification.json`. I did not rerun the 13 reported tests. I ran one disposable fixture for the remaining identity concern.

| Original finding | Verdict | Evidence |
|---|---|---|
| Malformed gzip lacks JSON receipt | **Addressed** | `_restore_archive_and_check` catches `EOFError`, `zlib.error`, and tar errors and raises the fixed `archive decoding error`; the new half-truncated gzip test checks JSON and empty stderr. |
| Reference/metadata inventory absent | **Partly addressed** | `metadataSha256` now names and hashes the sidecars, checks their presence and regular-file type, and requires `head` to appear in `refs.txt` and `worktrees.txt`. However, `cachedOriginMain` is validated only as hex and never reconciled with `refs/remotes/origin/main`; `head` is accepted as any substring rather than the value of the intended ref/worktree field. A disposable empty archive with `cachedOriginMain` set to `c`×40 while `refs.txt` records origin/main as `b`×40 returned exit 0 / `verified`. See `snapshot_archive.py` lines 45–48 and 141–143. **Medium remaining spec gap.** |
| Restored symlink mode unchecked | **Addressed** | `_verify_restored_symlink` compares `lstat` mode with the manifest and the new test rejects mode `0o700` where the platform restores a different mode. |
| OS errors disclose untrusted manifest paths | **Addressed for the reported case** | Raw OS errors are converted to fixed messages in `_restore_archive_and_check`/`verify_snapshot`; the new long-name fixture checks that its marker is absent from stdout and stderr. The receipt still deliberately includes the caller-supplied `snapshot` argument. |
| Incomplete archive exception boundary | **Addressed** | Archive iteration/member I/O is inside the conversion boundary, and the CLI returns a JSON failure in the new regression test. |
| Whole-archive/all-member buffering | **Addressed** | `_hash_file` and `_hash_stream` use bounded blocks; members are copied directly into the temporary restore tree and hashed there. The manifest and per-block data remain in memory, as expected. |

The saved receipt for the original archive reports `verified`, 338 files, 0 symlinks, 41 deletions, and no issues. This confirms the migrated manifest runs through the new verifier; it does not exercise symlink restoration. No other breakage emerged from the fix diff in this scoped pass.

## Exact-ref and worktree parsing re-review — 2026-10-09

**Remaining identity finding: addressed for the archived snapshot.** `_parse_refs` requires exact SHA/ref pairs with unique names. `_verify_metadata` compares `cachedOriginMain` with exactly `refs/remotes/origin/main`, then requires one worktree at manifest `root` whose `HEAD` equals manifest `head` and whose branch ref resolves to that same SHA. The original archive uses that format, and the appended implementation report says the 17-test suite and a temporary copy of the original archive pass. I did not rerun those checks.

**New conditional limitation (medium): ancillary detached worktrees are rejected.** `_parse_worktrees` accepts only `worktree`, `HEAD`, and `branch` lines, and `_append_worktree_record` requires all three. Git's porcelain worktree inventory may contain a `detached` record for a different checkout. A disposable fixture with a valid root worktree plus an unrelated detached worktree returned exit 1, `invalid worktree inventory`, even though the root/head/branch and origin/main identities matched. This does not affect the current archived inventory, which contains two branch worktrees. If the verifier is intended for subsequent snapshots, parse valid detached/locked/prunable ancillary records while continuing to require the selected root record to have a matching branch.

## Detached-record fix re-review — 2026-10-09

**Ancillary detached-worktree limitation: addressed.** `_parse_worktrees` now accepts a `worktree`/`HEAD`/`detached` record, and `_append_worktree_record` enforces exactly one of `branch` or `detached`. The new test has a valid branched manifest-root checkout plus an unrelated detached checkout and expects `verified`. The implementer reports 18 passing tests; I did not rerun them. The original archive continues to verify.

**New high-severity regression in the JSON failure contract:** if the manifest `root` selects a detached checkout, `_verify_metadata` reaches `refs.get(checkout["branch"])` even though a valid detached record has no `branch` key. This raises `KeyError`, which `verify_snapshot` does not catch, so the CLI prints a traceback instead of a failed JSON receipt. See `snapshot_archive.py` lines 141–151 and 219–233. Return a fixed `SnapshotError("head identity mismatch")` when the selected root record lacks a branch. This is a static inspection finding from the tiny parser change; no tests were rerun.
