# Matt single-route migration

Approved plan: [migration plan](docs/plans/2026-10-09-matt-single-route.md).

- [x] Preserve original source and runtime configuration outside discovery; retain checkpoint `7a1f459` and recovery branch.
- [x] Sync local main with live origin/main `0ef7223`; merge into the migration branch as `cd8e993`.
- [x] Install pristine Matt 1.3.1 in Codex and Claude, including implement-spec, pr and retro.
- [x] Archive 31 legacy packages; disable competing bindings and reconcile runtime steering.
- [x] Publish the single routing policy, canonical explicit Ship, ownership helper and restoration tooling.
- [x] Verify snapshot preservation, owned ticket execution, diagnosis-only and requested-fix behavior, and real runtime catalogs.
- [x] Close scoped final Standards and Spec findings; publish seven passing restoration tests and exact-original rollback evidence.
- [x] Write a durable handoff.
- [x] Coordinate shared mutation ownership with the investment-desk task; its five paths remain preserved and unstaged.
- [x] Commit reviewed migration and final evidence as `596b74e`; preserve all five foreign live paths byte for byte.

The investment-desk task confirmed ownership of the concurrent adoption/recovery changes and paused shared edits and Git mutations for this local commit window. Its five paths remain byte-for-byte preserved and its additions are excluded from this migration review.

Private receipts and backups: `/Users/snow/.agents-archive/2026-10-09-matt-single-route`.
Handoff: [resume state](docs/handoffs/2026-10-09-matt-single-route.md).
No push, PR or release is in scope. The existing snapshot worktree remains untouched.

## Accepted decisions

Matt is the sole active feature route. Substantive features use spec, vertical-slice tickets and one implement-spec invocation; small known work uses implement. Accepted scope, tickets and test boundaries cover routine reversible decisions and local commits. Ship remains explicitly human-invoked; Matt pr supplies the body. Native plugin caches remain pristine. Manual native updates and optional Claude auto-update are documented.

The exact-original snapshot plus matching runtime backups is the default rollback. The reconciled archival overlay has a known reference gap and is not execution-ready. Historical legacy checks remain 115 passed and five failed; preservation does not repair them.

Closeout complete. The committed ownership guide contains the reviewed test-command/fresh-review-fix corrections; its live version remains owned by the coordinated investment-desk task. That task should retain the committed corrections when reconciling its later delta. The only remaining checkout changes belong to that task.
