# Handoff

## Active work

- Goal and accepted scope: complete the approved migration to Matt's sole active feature route, preserve rollback, sync main, and make local scoped commits. No release, push or PR requested.
- Plan: [accepted migration](../plans/2026-10-09-matt-single-route.md). The associated routing policy has since been removed.
- Integration branch: `codex/matt-single-route-20261009`; implementation commit `596b74ef7ad0a7a8570189d85dcde29a09d4aa54`; this handoff is recorded by a subsequent local documentation commit. Local main and origin/main are `0ef7223f8c5590d3a7f084a5f6eced6c47a54d80`.
- Active ticket workers: none. The existing foreign snapshot worktree `/Users/snow/.agents-worktrees/stage3-skill-snapshot` is retained at `d4558dd08aad04347e6cc40f364b8ad305418477`.
- Shared mutation ownership coordinated: investment-desk task `01a0efa0-33be-7073-9309-579f8a668e2e` confirmed its five foreign paths, no .agents lease/run, and a pause for this scoped local commit.

## Evidence and decisions

- Matt 1.3.1 active in both runtimes; 27 promoted packages verified byte-identical to upstream `b0618bc436ad893b3c5e84e55fba86586d34a404`. Requested implement-spec, pr and retro are present.
- 31 legacy packages archived and removed from discovery; exact Codex path disables prevent accidental resurrection. Runtime steering follows one acceptance boundary and explicit Ship.
- Executed checks: snapshot 19 tests, reviewed Git-helper baseline 13 real Git fixture tests, deployed restoration checker 7 tests, historical diagnostic package 3 Node tests. Real three-ticket execution passed 40 integrated tests plus 8 independent acceptance assertions; requested bug fix passed 5 tests and original CLI replay; RCA-only probe left source unchanged.
- Full temporary rollback and actual Codex legacy discovery succeeded. Final scoped Standards and Spec findings are closed in reviewed drafts; restoration code and guide are deployed. See [verification](../agents/verification.md), [Spec review](../agents/final-spec-review.md), and [Standards review](../agents/final-standards-review.md).
- Complete private evidence and exact runtime backups: `/Users/snow/.agents-archive/2026-10-09-matt-single-route`. Never publish raw configs. Recovery checkpoint `7a1f459`; [restore guide](../agents/restore-legacy.md).
- Known limits: original legacy checks have five historical failures; the optional reconciled overlay has a missing autodev reference. Controlled fixtures are not production application QA.
- Concurrent edits excluded from this migration: unstaged additions to `scripts/matt_git.py` and `docs/agents/worktree-ownership.md`, and untracked `scripts/matt_adoption.py`, `scripts/matt_commit_recovery.py`, `tests/matt-workflows/test_matt_adoption.py`. Their owner paused those edits for the coordinated commit window. Do not overwrite, stage, revert, or claim these additions reviewed.

## Resume

Migration implementation is complete at `596b74ef7ad0a7a8570189d85dcde29a09d4aa54`. No migration workers or registered ticket worktrees remain active. The migration writer lease is released at closeout. No push, PR, or release occurred.

The coordinated investment-desk task owns the five remaining live path changes. All five stayed byte-for-byte unchanged during both migration commits. Its adoption/recovery additions are outside this migration review. The committed ownership guide includes the reviewed test-discovery correction and fresh review-fix worker guidance; the preserved live guide has the other task's previous bytes, so that task must reconcile its delta without undoing those committed corrections. Do not stage or revert its paths as cleanup.

For new substantive features, invoke `to-spec`, `to-tickets`, and `implement-spec` for the accepted backlog. Use `grill-with-docs` first when decisions need discussion; use `implement` for small known work. Explicitly invoke `ship` when release is desired; it uses Matt `pr` for the body. Start a fresh session for the new catalog.

The active configuration checkout must stay on `codex/matt-single-route-20261009` until integrated. To sync new main changes, fetch and merge origin/main into this active branch under verified checkout ownership. Native plugin updates remain independent of this source checkout. Follow [restore guide](../agents/restore-legacy.md) for native update commands and deliberate rollback; raw runtime backups stay private.

Future migration publication requires an explicit release request and the installed Ship gates. No additional implementation work is pending for this migration.
