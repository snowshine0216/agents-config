# Mode · Backlog — Per-Mode Entry Contract (Case 3)

Goal: document the **backlog-mode** loop end-to-end. This is the per-mode index for case 3 — N IN-scope items run through the full per-item case-2 pipeline sequentially, plus two run-level gates at end of Phase 2.

Mode is detected at [intake.md](intake.md) (≥ 2 items, OUT-classification signals → `backlog`). Web-vs-non-web is detected once at intake and locked into MASTER-PLAN.md; it applies to every IN item.

## Decompose contract

[decompose.md](decompose.md) → full path (not single-task). Produces:

- `MASTER-SPEC.md` — IN/OUT classification with one paragraph per OUT (blocker + recommended unblock path). No silent omissions; every input item is classified.
- `MASTER-PLAN.md` — mode, project type, runtime, role bindings, PR shape, and locked item ordering.
- `PROGRESS.md` — N rows × 13 columns: spec / grill / plan / branch / impl / drift / PR / QA / verify / review / pr-review / fix / merge.
- `SKIPPED.md` — M OUT rows with rationale; orchestrator never re-tries OUT items without explicit user instruction.

### Degenerate case: N = 1

If decompose yields N = 1 (only one IN-scope item after OUT-classification), retain `mode: backlog` because the original input still required backlog decomposition and OUT-item accounting. PROGRESS.md keeps all 13 columns; SKIPPED.md records the OUT items; the remaining IN item still runs the backlog pipeline below, including spec, grill, and plan. Only the run-level cross-item analysis degenerates to a single-item sanity check. Plan decision #14.

### Cost warning at intake (N ≥ 5)

Each IN item costs roughly three `author` dispatches plus four or more worker/reviewer dispatches. For N ≥ 5, surface the projected dispatch count and the role bindings recorded in MASTER-PLAN.md. Users can change runtime bindings explicitly; the workflow no longer embeds a provider-specific cost override.

## Dependency-scan step (NEW — between decompose and the first item's spec)

This step exists because "priority order, smallest first" breaks when item B depends on item A's code. Use the `scout` role to establish dependency order.

Sequence:

1. After decompose writes `MASTER-SPEC.md`, dispatch `scout` to read every IN row and propose an ordering respecting code dependencies.
2. The orchestrator reviews the proposed ordering. It may approve verbatim or amend with a one-line rationale.
3. The locked ordering is written into `MASTER-PLAN.md` under an `Item order:` line, e.g. `Item order: 001, 003, 002` (zero-padded ordinals).
4. The dispatch template for this step lives in [subagent-prompts.md](subagent-prompts.md) → "Dependency scan" (added in a separate task).

If delegation is unavailable, the orchestrator runs the same read-only scan directly. Only ask the user for ordering when the evidence is genuinely ambiguous.

## Per-item pipeline (full, no shortcuts)

After dependency-scan locks ordering, the orchestrator runs each IN item through the full case-2 pipeline. No item-level shortcuts. Plan decision #5.

```
spec (author)
   → grill (author)
   → plan (author)
   → branch
   → impl (worker)
   → drift (reviewer)
   → ship (ship: PR + docs + inline review)
   → [(qa ⊕ verify) ‖ pr-review] (reviewer)
   → fix
   → merge
```

| Phase | Skill / dispatch | Verdict file |
|-------|------------------|--------------|
| spec | `author`; brainstorming skill or bundled fallback | `items/<id>-spec.md` |
| grill | `author`; grill-with-docs or bundled fallback | `items/<id>-grill.md` (`^Verdict: PASS`) |
| plan | `author`; writing-plans or bundled fallback | `items/<id>-plan.md` |
| branch | `git switch -c` | none |
| impl | `worker`; canonical skill or bundled fallback | commit SHA |
| drift | `reviewer`; bundled prompt | `items/<id>-drift.md` |
| ship | `ship` — PR + docs + inline review | `items/<id>-ship.md` + `items/<id>-review.md` |
| post-ship verify | `qa` (web) **XOR** `verify` (non-web) | `items/<id>-qa.md` OR `items/<id>-verify.md` |
| pr-review | Canonical `code-review` or direct `reviewer` fallback against open PR | `items/<id>-pr-review.md` |
| fix | `worker` if any of 3 post-ship verdicts FAIL | re-dispatches only failed verifiers |
| merge | `gh pr merge --squash --delete-branch` (Mode A) | merge commit SHA |

Per-item exit contract — identical to cases 1 and 2: the three post-ship verdicts ((qa|verify), review, pr-review) all PASS or PASS-WITH-NITS, plus drift + ship verdicts PASS.

## Cross-item ordering

Sequential in the locked order from the dependency scan. **Parallel item execution is OUT OF SCOPE** — it requires multi-worktree isolation the current skill doesn't model. Plan decision #7.

The state graph self-serializes: the next item's branch state is blocked by the prior item's merge state. Record this in PROGRESS.md and mirror it into a runtime task API when available.

This makes the cross-item ordering visible to fresh-session resume — see [resumability.md](resumability.md).

## Task graph (run-level)

For each IN item in locked order, initialize the full per-item state graph. Append `run-doc-sync → run-final-verify → run-close-out`, blocked first by the last item merge. PROGRESS.md is authoritative.

`<last-id>` is the last IN item in the locked order. The close-out task leaves the feature branch / rollup PR open for user landing — autodev does not merge the feature branch into the project default branch (see [protected-branches.md](protected-branches.md)).

## Run-level gates at end of Phase 2

These two gates run **once at end of Phase 2**, not per item. Plan decision #6.

### `run-doc-sync.md` — reviewer audit

Verifies CONTEXT.md / `docs/adr/**` / README.md changes match every functional change across all merged items. Template lives in [subagent-prompts.md](subagent-prompts.md) → "Run-level doc-sync".

- Reads `MASTER-SPEC.md` to enumerate IN items.
- Reads each `items/<id>-grill.md` to find inline doc commits.
- Runs `git diff <base>...HEAD -- 'CONTEXT.md' 'docs/adr/**' 'README.md'`.
- For each functional change in the diff (new module, new endpoint, new term), verifies it has matching doc coverage.
- Writes `run-doc-sync.md`. **Verdict: PASS** only when every functional change is fully covered.

### `run-final-verify.md` — reviewer smoke test

Invokes `verify` against the integrated feature branch. Template lives in [subagent-prompts.md](subagent-prompts.md) → "Run-level final-verify".

- If the run touched a CLI entry, runs the CLI.
- If it touched an HTTP server, exercises an end-to-end request.
- **Escape-hatch PASS:** if there is no integrated entry point ("library with no entry"), the verdict is `PASS — No integrated entry point — per-item verifies sufficient.`

## Doc-sync FAIL behavior (USER-LOCKED — surface to user)

**When `run-doc-sync.md` says FAIL, the orchestrator writes a one-line manual-fix path into `run-doc-sync.md` and stops. No autonomous re-grill of any prior item.** Plan open issue #4, user-locked safer option.

Rationale: re-grilling a prior item can rewrite ADRs that downstream merged items have already built on top of (drift risk — the downstream item's plan / impl was authored against the *old* ADR text). The autonomous re-grill path is documented in the open-issue note for awareness, but the active behavior in this skill is **surface, not retry**.

Concretely on FAIL:

1. The verdict file's first line is `Verdict: FAIL`.
2. The orchestrator appends a `Manual fix path:` line listing the missing doc coverage by file + functional change (e.g. `Manual fix path: append <term> to CONTEXT.md glossary; create docs/adr/0012-<slug>.md covering <decision>`).
3. PROGRESS.md run-level row records `⛔ doc-sync FAIL — see run-doc-sync.md` and the close-out task is left in `pending` (not failed — the run is paused for the user, not aborted).
4. The orchestrator stops. No re-dispatch of any prior item's grill. No silent commits to CONTEXT.md or `docs/adr/**`.

The user reads the manual-fix path, lands the doc edits themselves, and either re-runs `run-doc-sync` or closes out the run.

## Run-level exit contract

The run is "done" only when ALL of the following hold:

1. Every IN row has its 6 verdict files (`grill`, `drift`, `ship`, `(qa|verify)`, `review`, `pr-review`) + 2 presence-only files (`spec.md`, `plan.md`).
2. `run-doc-sync.md` says `Verdict: PASS` (or all CONTEXT/ADR/README changes already happened inline via per-item grill commits and the run-level diff is empty).
3. `run-final-verify.md` says `Verdict: PASS` or `Verdict: PASS — No integrated entry point — per-item verifies sufficient.`

If any of the three conditions fail, the run is not "done." The orchestrator does not write a close-out summary or delete `.autodev-current` until they hold.

## Per-item exit contract

Identical to cases 1 and 2: three post-ship verdicts ((qa|verify), review, pr-review) all PASS or PASS-WITH-NITS, plus drift + ship verdicts PASS. Plus grill verdict PASS (backlog mode runs grill on every item).

## Links

| File | Why it matters in backlog mode |
|------|----------------------------------|
| [decompose.md](decompose.md) | Full decomposition: IN/OUT, MASTER-SPEC, MASTER-PLAN, PROGRESS, SKIPPED |
| [spec.md](spec.md) | `author` per item |
| [grill.md](grill.md) | `author` auto-accept per item |
| [plan.md](plan.md) | `author` per item |
| [branch.md](branch.md) | Per-item `git switch -c <branch-prefix><id>` |
| [implement.md](implement.md) | `worker` per item |
| [drift-check.md](drift-check.md) | `reviewer` bundled logic |
| [ship.md](ship.md) | `ship` produces PR + docs + inline review per item |
| [qa.md](qa.md) | Web-only branch of the post-ship XOR |
| [verify.md](verify.md) | Non-web branch of the post-ship XOR |
| [review.md](review.md) | Inline capture from `ship`; no separate dispatch |
| [pr-review.md](pr-review.md) | Canonical or fallback review of each open PR (distinct downstream phase) |
| [triage-fix.md](triage-fix.md) | Consumes the 3 post-ship verdicts per item |
| [merge.md](merge.md) | Per-item pre-merge check; includes grill line in backlog mode |
| [phase-gate.md](phase-gate.md) | All artifacts required per item; no absence-OK exceptions |
| [final-validation.md](final-validation.md) | Run-level path: doc-sync + final-verify + close-out |
| [subagent-prompts.md](subagent-prompts.md) | Dependency scan, run-level doc-sync, run-level final-verify templates |
| [doc-sync.md](doc-sync.md) | The mechanics the run-level doc-sync gate enforces |
| [cost-budget.md](cost-budget.md) | N ≥ 5 dispatch and role-binding warning |
