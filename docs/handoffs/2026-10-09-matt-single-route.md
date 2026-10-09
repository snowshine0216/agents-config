# Handoff

## Active work

- Goal and accepted scope: complete the approved migration to Matt's sole active feature route, preserve rollback, sync main, and make local scoped commits. No release, push or PR requested.
- Plan: [accepted migration](../plans/2026-10-09-matt-single-route.md). Routing: [policy](../agents/skill-routing.md).
- Integration branch: `codex/matt-single-route-20261009`; current commit `cd8e993ecef507eba49be4236a1f3570729089a9`. This is the main-sync merge, not the final migration commit. Local main and origin/main are `0ef7223f8c5590d3a7f084a5f6eced6c47a54d80`.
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

1. Identify the concurrent owner and serialize shared mutations. Do not assume a quiet process list establishes ownership. Preserve all foreign edits.
2. Read current status, index, active tasks and leases. Reacquire a checkout-bound lease after coordination; the migration's lease is released at this handoff. Private lease identity/state is recorded in `migration-state.json`, not reusable permission for another worker.
3. Merge only the approved ownership-guide corrections from `/tmp/matt-final-fix-implementation/docs/agents/worktree-ownership.md`: test discovery must use `tests/matt-workflows`, and a frozen ready worker's review fix requires a fresh registered worker. Preserve concurrent adoption documentation.
4. Inspect the existing staged migration snapshot. Stage final owned restoration scripts, seven-test file, guide/plan/report/receipts, verification, review reports, PROGRESS and this handoff with literal paths. Keep foreign helper changes outside the migration commit unless their owner explicitly coordinates a separately reviewed scope.
5. Verify the exact proposed commit's helper baseline and diff; use explicit test patterns so unreviewed foreign tests are not silently included. Complete the local migration commit under the verified writer lease. Update this handoff with its SHA and release the lease. Do not invoke Ship or publish.

The active configuration checkout must remain on this migration branch until the migration is integrated. Plugin updates are independent of the checkout; local policy and canonical Ship still depend on this source tree. Start a fresh session to pick up the new catalog.
