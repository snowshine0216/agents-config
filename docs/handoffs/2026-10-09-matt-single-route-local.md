# Handoff

## Active work

- Goal and accepted scope: apply the approved single Matt route to this host's Codex/Claude discovery and steering, preserve reversible local runtime changes, and make restoration fixtures portable. Scope is already accepted by [original plan](../plans/2026-10-09-matt-single-route.md) and the user implementation request; [local rationale](../plans/2026-10-09-matt-single-route-local.md) adds no approval gate.
- Integration branch: `codex/matt-single-route-xuyin-20261009`; starting HEAD/main/origin-main `6f0d44190a3f52c688910508d6f7a0f716f964dc`. Parent owns existing-checkout writer lease `codex-root` / `matt-single-route-local`; no ticket run or ticket worktrees were created.
- Bounded implementers: deployment owns runtime helper/config/backups/receipt; portability owns historical restore-script fixture portability; policy owns active routing/restore instructions and these local records. Parent owns verification, reviews and scoped Git mutations.
- Existing owned checkout: `/Users/xuyin/.agents`. Foreign checkout `/Users/xuyin/Documents/Repository/qa-skills-worktrees/diagnosis-repair-global` at `0b31b2d16798ddfec8d34d871ffe8fa04a29899d` and untracked `skills/qa-wdio-fix-jobs` symlink remain untouched.

## Evidence and decisions

- Historical migration was merged before this task. Older reports and inventory refer to the original host; its private archive `/Users/snow/.agents-archive/2026-10-09-matt-single-route` is unavailable here. Do not convert that historical path into an invented local archive or claim old-host rollback was rehearsed locally.
- Local preservation and native discovery evidence belong in [runtime receipt](../agents/local-runtime-receipt.json); safe local verification and limits belong in [local verification](../agents/local-verification.md). Private runtime configs stay outside Git.
- Parent verified 27/27 installed Codex Matt skill hashes against historical upstream inventory, 3/3 historical Node diagnosis tests, and canonical Ship structural validation.
- Original local Python baseline: 40 tests, 39 passing, one unavailable-archive error. After portable archive fixtures and migration safety repairs, parent executed 64/64 passing Python tests. Snapshot preservation verified 239 files; runtime fixture restoration verified all 439 entries with unrelated work retained.
- Fresh native Codex metadata catalog selected four qualified Matt workflows and canonical Ship, while three retired names were unavailable. Fixture-only remapped restoration selected exact preserved Claude stage-done bytes with Matt invocation-disabled; all 439 entries were verified before mapping and the fixture was removed. Original local Codex stage folders lacked SKILL.md; the initial failed direct catalog probe is retained.
- The first disposable behavioral probe failed: ephemeral coordination wrote directly rather than using delegated workers. A persisted-session retry remains active. No claim of current behavioral completion is made yet.
- Active policy retains one material acceptance boundary, authorized scoped local commits, explicit human Ship, pristine native plugin, frontend Playwright proof and fixed-base Standards/Spec review. Native catalog evidence does not replace a fresh behavioral feature probe.
- No push, PR, protected merge, or release is authorized by this implementation request.

## Resume

- Finish the persisted-session multi-ticket behavioral retry; retain its result and exact fixture/agent evidence.
- Complete Standards/Spec review, repair important in-scope findings and bind verification to the resulting integration revision. Current fixture, native catalog and preservation checks already passed; repeat relevant checks if repairs change their scope.
- Update this record and [local verification](../agents/local-verification.md) with final executed evidence, exact commit/review identity and remaining gaps. Release the parent's lease at closeout; preserve foreign paths.
- Recovery: follow [restore guide](../agents/restore-legacy.md) for this host's local runtime undo. Complete old-host legacy restoration requires recovery of the original archive first.
