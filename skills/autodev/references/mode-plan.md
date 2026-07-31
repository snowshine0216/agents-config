# Mode · Plan — Per-Mode Entry Contract (Case 1)

Goal: document the **plan-mode** loop end-to-end so the orchestrator (and a fresh-session resume) can drive a user-authored plan from intake to merge without re-deriving spec or grill content. This file is the per-mode index for case 1; it links into the existing per-phase references for the actual gate behavior — it does not re-implement them.

Mode is detected at [intake.md](intake.md) (paths + commands → `plan`). Web-vs-non-web is also detected once at intake and locked into MASTER-PLAN.md; it decides whether the post-ship verifier is `qa` (web) or `verify` (non-web).

## Entry contract

The orchestration loop's **first dispatch is `impl`** via the `worker` role. Use `subagent-driven-development` when installed or the bundled implementation fallback. `spec`, `grill`, and `plan` states are immediately marked `⏭️` for graph integrity.

| Task | Marked | Note recorded in PROGRESS.md |
|------|--------|------------------------------|
| `001-spec` | completed ⏭️ | `⏭️ user-provided` |
| `001-grill` | completed ⏭️ | `⏭️ user-authored input` |
| `001-plan` | completed ⏭️ | `⏭️ user-provided` |
| `001-branch` | starts unblocked | — |

The orchestrator never re-runs brainstorming or writing-plans in this mode. It also never invokes grill-with-docs.

Why the three ⏭️ tasks are created at all: so the task graph stays uniform with cases 2 and 3. A fresh-session resume detects their `completed` status with `⏭️` notes and skips them. Removing them would force [resumability.md](resumability.md) to branch on mode — extra logic for no gain. See plan decision #2 + open issue #5 in [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md).

## Phase 1 (decompose) is degenerate

[decompose.md](decompose.md) → "Single-task path" produces:

- `MASTER-SPEC.md` — one IN row, the user's plan filename or one-line title; mode = `plan` at the top.
- `MASTER-PLAN.md` — mode = `plan`; `Project type:` `web` or `non-web` (decides `qa` vs `verify` downstream); PR shape A unless `--rollup`; skill skips for `brainstorming` + `writing-plans` + `grill-with-docs`.
- `PROGRESS.md` — exactly one row. `spec`, `grill`, `plan` columns pre-filled `⏭️` with note `user-provided` / `user-authored input`.
- `SKIPPED.md` — empty file (kept for resumability code-path uniformity).
- `items/001-plan.md` — **verbatim copy** of the user's plan input. May carry inline `(autodev amendment)` lines added by the orchestrator before impl; do not overwrite the user's prose.
- `items/001-spec.md` — 5-line stub (see next section), marked `(inferred from plan)`.

## Spec-stub amendment rule (MANDATORY)

The 5-line stub is the authoritative source for QA / verify adversarial walkthroughs in this mode. Without it, the post-ship verifier has nothing to walk through. Plan decision #8 + open issue #1.

Format:

```
# 001-spec (inferred from plan)

Goal: <one line, paraphrased from the plan's intent>
Acceptance criteria:
  - <copied verbatim from plan's verification points>
  - <one bullet per verification point>
Constraints: <one line — protected branches, infra limits, anything load-bearing>
```

**Before committing `items/001-spec.md`, the orchestrator MUST:**

1. Read the plan's verification points / "how we know it works" / acceptance section.
2. Copy each verification point as a bullet under `Acceptance criteria:`.
3. Verify by `grep -c "  - " items/001-spec.md` ≥ 1.
4. Commit `items/001-spec.md` and `items/001-plan.md` in one commit: `decompose(001): user plan + inferred spec stub`.

Without this amendment, downstream `qa` / `verify` runs degrade to "looks like the code does what the plan said" rather than "the acceptance criteria were exercised." That's the regression this rule exists to prevent.

## Grill is always skipped in plan mode

Plan decision #4. The user authored both the plan and (implicitly) the acceptance criteria; re-grilling fully user-authored content rewrites user intent, which is the exact failure mode autodev exists to prevent. The orchestrator never dispatches `grill-with-docs` in this mode.

- PROGRESS.md grill column: pre-filled `⏭️ user-authored input`.
- `items/001-grill.md` **does not exist.**
- [phase-gate.md](phase-gate.md) accepts the absence of `items/001-grill.md` **iff** PROGRESS shows the `⏭️ user-authored input` note for that row.
- [merge.md](merge.md) pre-merge check skips the `grep -q "^Verdict: PASS" items/001-grill.md` line when `<mode>` = `plan`.

See [grill.md](grill.md) → "Per-mode behavior" for the matching skip row in the canonical grill doc.

## Phase 2 — every downstream gate runs unchanged

```
[branch] → [impl] → [drift] → [ship: PR + docs + inline review]
                                 │
                                 ▼
                  ┌──────────────────────────────────┐
                  │  qa  ⊕  verify  ‖  pr-review     │
                  │  (web)  (non-web)  (code-review)│
                  └────────────────┬─────────────────┘
                                   ▼
                          triage-fix loop
                                   │
            (3 post-ship verdicts PASS / PASS-WITH-NITS)
                                   ▼
                                merge
```

| Phase | Skill / dispatch | Verdict file |
|-------|------------------|--------------|
| branch | `git switch -c` (orchestrator-direct) | none — branch existence checked by [phase-gate.md](phase-gate.md) |
| impl | `worker` implementation contract (ENTRY) | commit SHA recorded |
| drift | `reviewer` bundled logic | `items/001-drift.md` (`^Verdict: PASS`) |
| ship | `ship` (orchestrator-direct); canonical review evidence or direct reviewer fallback | `items/001-ship.md` + `items/001-review.md` |
| post-ship verify | `qa` (web) **XOR** `verify` (non-web). Never both. Plan decision #10 | `items/001-qa.md` OR `items/001-verify.md` |
| pr-review | Canonical `code-review` or direct `reviewer` fallback against the open PR | `items/001-pr-review.md` |
| fix | `worker` if any of the 3 post-ship verdicts FAIL | re-dispatches only failed verifiers |
| merge | `gh pr merge --squash --delete-branch` (Mode A) | merge commit SHA |

The web/non-web flag detected at intake decides whether the post-ship verifier task is named `001-qa` or `001-verify`. **Exactly one is created** — see [phase-gate.md](phase-gate.md) and [qa.md](qa.md) / [verify.md](verify.md). The graph never carries both.

## Review is captured inline by `ship`

Plan decision #11. `ship` owns PR creation, relevant documentation updates, and the in-flow review artifact. Capture canonical review evidence when the installed skill provides it; otherwise run a direct `reviewer` fallback inside the ship phase. Write the result to `items/001-review.md`. **No separate review task in plan mode.** See [ship.md](ship.md) → "Capturing `ship`'s built-in review" and [review.md](review.md).

If canonical ship review or the direct reviewer fallback surfaces blockers, ship's own state fails and [triage-fix.md](triage-fix.md) consumes the findings. The `001-review` verdict is never written without actual review evidence.

## Task graph (canonical)

Verbatim from [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Case 1 (plan mode) task graph":

```
Initialize these PROGRESS.md states and mirror them into a runtime task API when available:

`001-spec ⏭️ → 001-grill ⏭️ → 001-plan ⏭️ → 001-branch → 001-impl → 001-drift → 001-ship → {001-qa XOR 001-verify, 001-pr-review} → 001-fix → 001-merge`

Ship owns the in-flow review artifact; there is no separate review task.
```

No separate `001-review` task — the review verdict is a side-effect of `001-ship` (captured inline).

## Loop exit contract

Three post-ship verdicts must say `PASS` or `PASS-WITH-NITS`:

- exactly ONE of `items/001-qa.md` (web) or `items/001-verify.md` (non-web)
- `items/001-review.md` (produced inside `ship`)
- `items/001-pr-review.md` (canonical or fallback review of the open PR)

Plus `items/001-drift.md` and `items/001-ship.md`. The `001-spec.md` and `001-plan.md` files exist from Phase 1 (presence-only). `001-grill.md` does NOT exist (pre-skipped).

The merge gate ([merge.md](merge.md) → "Pre-merge check") checks `^Verdict: PASS|PASS-WITH-NITS` on each of `{drift, ship, (qa|verify), review, pr-review}` plus `spec.md` + `plan.md` presence. The `grill.md` line is skipped for plan mode (see "Grill is always skipped" above).

## Phase 3 — final validation

[final-validation.md](final-validation.md) → "Single-task runs" path: build / test sanity check + run-level doc-sync (typically a no-op in plan mode because the user's plan already encoded the intent) + final `verify` smoke. See that doc for the per-mode escape hatches.

## Links

| File | Why it matters in plan mode |
|------|------------------------------|
| [spec.md](spec.md) | Presence-only — phase is pre-completed; never re-dispatched in plan mode |
| [grill.md](grill.md) | Per-mode behavior table records the plan-mode skip rationale |
| [plan.md](plan.md) | Presence-only — verbatim user input; orchestrator never re-runs `writing-plans` |
| [branch.md](branch.md) | First non-skipped phase |
| [implement.md](implement.md) | ENTRY `worker` dispatch |
| [drift-check.md](drift-check.md) | `reviewer` bundled logic |
| [ship.md](ship.md) | `ship` produces PR + docs + inline review |
| [qa.md](qa.md) | Web-only branch of the post-ship XOR |
| [verify.md](verify.md) | Non-web branch of the post-ship XOR |
| [review.md](review.md) | Inline capture from `ship`; no separate dispatch |
| [pr-review.md](pr-review.md) | Canonical or fallback review of the open PR |
| [triage-fix.md](triage-fix.md) | Consumes the 3 post-ship verdicts |
| [merge.md](merge.md) | Pre-merge check; grill line skipped for plan mode |
| [phase-gate.md](phase-gate.md) | Accepts absence of `001-grill.md` iff PROGRESS shows ⏭️ note |
| [final-validation.md](final-validation.md) | Single-task path |
| [subagent-prompts.md](subagent-prompts.md) | Drift template (no skill); impl subagent prompt |
