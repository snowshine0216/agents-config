# Verification and closure details

Read on demand from `~/.agents/AGENTS.md`: when planning substantive work, deciding which tests to write, handling a correction, grading, or closing. The core file's rules still apply; this file adds the detail.

## Automatic detection, test creation and enforcement

At intake and whenever scope or code changes, determine which checks apply. During approved implementation, write or extend missing tests in the same change, prove they detect the intended failure and rerun verification, without waiting for the user to request a testing technique. For planning or read-only review, identify gaps without creating tests.

- **Intake.** Start from the project baseline and accepted criteria, infer risks from the request and affected capabilities, and compare them with the project's test matrix. Prompt wording may add requirements; it cannot waive them.
- **Each edit.** Recompute from added, modified, deleted and renamed paths (`trust-loop.mjs plan --worktree`). Flag unknown executable boundaries for classification.
- **Before each behavior.** Reuse effective tests. For each gap, write the missing test, connect it, demonstrate failure, then repair and rerun. A script name or empty skeleton provides no coverage.
- **Closure.** `trust-loop.mjs verify` (or the project's native verifier) recomputes requirements from the reviewed base and the committed candidate. `FAIL` (exit 1) and `UNPROVEN` (exit 2) both block completion. CI never edits the candidate or calls a model to manufacture a pass.

## Stage policy

Before substantive edits, declare explicit decisions (`required`, `optional`, `excluded`, `pending-authority`) for all seven stages (`quick`, `full`, `deep`, `replay`, `live`, `hosted`, `release`), with evidence types and test seams. Derive minimum coverage from scope and changed paths (`scripts/trust-loop/routing.mjs`, or `trust-loop.mjs plan` where a project adapter exists): property tests for variable input or transforms, a contract test plus separate property and fuzz checks for untrusted input, bounded models for consequential state transitions/retries/concurrency, targeted mutations for critical invariants, offline replay for external integrations, and real browser tests for UI changes. Report each stage's status separately. Preserve failed retry attempts and unresolved gaps visibly.

## Corrections

Route every operator correction to the highest effective layer: `architecture / domain boundary` → `types / checked constructors` → `static / AST / lint check` → `integration / journey / property / mutation test` → `bounded model / runtime assertion` → `prose rule (judgment calls only)`. Use `debugging-and-error-recovery` with `test-driven-development`. Where the project has an adapter, record the correction so `correction.proof` binds its ledger row to a failing-first run at the original revision and a passing control.

## Isolation

Use temporary data directories, fixed clocks/seeds and offline replay. Never fetch credentials from another checkout. Never commit personal data, private photos/audio or unredacted traces.

## Grading and evidence

- **Fresh read-only grading.** Where independent grading is required, dispatch an approved fresh-context read-only reviewer bound to the exact task, candidate commit and run artifacts. A missing or unavailable reviewer yields `UNPROVEN`; never fall back silently to self-review, a less restricted client or an unapproved paid service.
- **Complete criterion coverage.** Every registered acceptance criterion and correction check must bind to executed passing evidence. Omitting a criterion, skipping a cited test, or supplying a stale, fast or dirty run fails closure even if every supplied row says `MET`.
- **Evidence boundary.** The tools in `~/.agents/scripts/trust-loop/` validate explicit expected criterion and check sets, exact candidate and run identity, stage and hashed artifact files; expectations come from accepted project policy, not the submitted results (see its `README.md`). A summary without a bound full manifest is UNPROVEN. Static client configuration is not runtime discovery; retain actual client transcripts for independent assessment. Local unsigned receipts do not authenticate their producer. No tool flag grants spending or release authority.
