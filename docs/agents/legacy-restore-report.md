# Final restoration fix wave

## Outcome

The draft contains a complete temporary recovery rehearsal, focused tests, a real Codex metadata discovery driver, and mirrored corrections to the restore guide, plan, ownership guide, and progress log. The source repository, persistent Codex/Claude configuration, and offline archive were read-only. No source commit, push, or release occurred.

The restored namespaces are explicit. **Exact original is the default rollback**:

- **Exact original:** 338 files from `pre-sync/files.tar.gz`, 41 deletion records enforced as absent, and eight hashed `runtime-before` copies. The original `.agents` tree and raw runtime files lived only in temporary directories.
- **Reconciled legacy baseline:** an optional archival comparison in a separate copy of that tree, overlaid with all 31 archived legacy packages (149 files) and all three template files from `legacy/manifest.json`. It is not execution-ready until its known reference gap is resolved.

The checker validates exact member inventories, archive digest and metadata, source/restored hashes and modes, symlink targets, package `SKILL.md` names and optional `agents/openai.yaml` files, template and runtime manifests, local Markdown reference candidates, and runtime steering pointers. It reuses the validated snapshot verifier's safe member extraction. Receipt: `restore-receipt.json`; source paths: `/Users/snow/.agents-archive/2026-10-09-matt-single-route/pre-sync`, `legacy/manifest.json`, `legacy/skills`, `legacy/templates`, `runtime-before/manifest.json`, and `/Users/snow/.agents/scripts/snapshot_archive.py`.
The precise source path inventory is also in `source-paths.json`.

## Executed evidence

RED: `python3 -m unittest discover -s /tmp/matt-final-fix-implementation/tests -p 'test_*.py' -v` returned 1 failure in 4 tests. The escaping-symlink case failed because the checker returned `restored entry mismatch` instead of refusing the unsafe target. The checker now rejects target traversal before copying.

GREEN: The same command passed 4/4 after the fix, then 5/5 after adding reference-definition coverage. `python3 -m py_compile /tmp/matt-final-fix-implementation/scripts/verify-legacy-restore.py /tmp/matt-final-fix-implementation/scripts/rehearse-codex-discovery.py` passed. `python3 /tmp/matt-final-fix-implementation/scripts/verify-legacy-restore.py /Users/snow/.agents-archive/2026-10-09-matt-single-route --receipt /tmp/matt-final-fix-implementation/restore-receipt.json` exited 0. Its receipt reports verified cleanup, 338 files/41 deletions, 31 packages/149 files, three templates, eight runtime files, and three resolved steering pointers.

Scoped review fix RED: the same unittest command failed 2/7. A snapshot tarball truncated to half length with its manifest digest updated escaped with a traceback and no JSON receipt. A missing archive directory containing a long `SECRET_MARKER_...` segment leaked that path into the failure receipt. GREEN: after stable issue codes and explicit EOF/gzip handling at the CLI boundary, the command passed 7/7; both negative CLI cases returned nonzero JSON receipts without tracebacks or marker leakage. The final successful archive check and live Codex catalog rehearsal were rerun after this correction.

Actual discovery: `python3 /tmp/matt-final-fix-implementation/scripts/rehearse-codex-discovery.py /Users/snow/.agents-archive/2026-10-09-matt-single-route /tmp/matt-final-fix-implementation` created an owned temporary Git fixture, populated `.agents/skills` from the exact-original snapshot, copied runtime backups privately, and invoked real `codex exec --json --ephemeral -s read-only` from that fixture. Invocation-only configuration disabled `mattpocock-skills@mattpocock` and retained all prior disabled paths while disabling live-global equivalents. The prompt explicitly selected `$implement $stage-done` for metadata inspection without executing either workflow. The explicit-selection runs returned both sources inside the fixture and `implement-spec` unavailable. The event file contains one completed agent item and no tool calls. See `discovery-receipt.json`, `discovery-events.jsonl`, and `discovery-response.txt`. The first run established that `implement` is explicit-only and does not appear without selection; its result was superseded by the explicit-selection run. Fixture cleanup was verified.

## Historical gaps kept visible

The old workflow's recorded baseline was **115 passed / 5 failed**. This rehearsal proves preservation, recovery structure, and Codex activation conditions. It does not certify that those five failures are repaired or that the old workflow works end to end in a production project.

The exact-original tree has seven unresolved Markdown link candidates; the reconciled tree has eight. The seven exact-original candidates are inherited, including example links and links in unrelated skills. The added candidate is `skills/stage-done/references/merge.md -> ../../autodev/references/protected-branches.md`: that target is a recorded pre-sync deletion and belongs only to the optional reconciled overlay. Do not resurrect intentionally deleted `autodev` code or describe that overlay as execution-ready. The checker reports these candidates rather than inventing target files or calling the historical process healthy. All three runtime steering pointers found in the backed-up steering Markdown resolve in both temporary variants.

For A3, the exact-original manifest-owned resources were restored and the actual Codex discovery check passed. The inherited seven link candidates and 115/5 health baseline remain disclosed. The reconciled overlay is archival comparison with its separate gap recorded in the receipt.

## Files and self-review

- `scripts/verify-legacy-restore.py`: deterministic structural recovery and JSON receipt; nonzero sanitized failure result for decoding, I/O, manifest, and receipt-write errors.
- `scripts/rehearse-codex-discovery.py`: actual ephemeral Codex catalog probe and private event receipt.
- `tests/test_legacy_restore.py`: tampered source, missing template, missing runtime backup, escaping symlink, reference-definition link, truncated archive, and secret-marked missing path.
- `docs/agents/worktree-ownership.md`: correct test discovery and fresh review-fix worker rule.
- `docs/agents/restore-legacy.md`: exact/reconciled distinction, historical baseline, checker command, release and Claude update boundaries.
- `docs/plans/2026-10-09-matt-single-route.md`: A3 now names complete restore checker and real Codex catalog rehearsal.
- `PROGRESS.md`: completed activation and batch checks reconciled; final review/handoff remains pending.

The checker is tied to the preserved `snapshot_archive.py` helper at its current absolute path and the archived schema. The raw runtime copies are never written into this draft or included in receipts; they are hashed and copied only inside temporary directories. The catalog event and response files are private draft evidence and should not be published without review. No test uses a fabricated passing catalog trace.
