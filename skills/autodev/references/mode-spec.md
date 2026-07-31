# Mode · Spec — Per-Mode Entry Contract (Case 2)

Goal: document the **spec-mode** loop end-to-end. This is the single-page contract that pulls together the spec-mode sections of the existing per-phase references for one IN-scope item authored by the user as a spec (Goals / Acceptance / Constraints). It is the canonical companion to [mode-plan.md](mode-plan.md) and [mode-backlog.md](mode-backlog.md).

Mode is detected at [intake.md](intake.md) (Goals / Acceptance / Constraints shape → `spec`). Web-vs-non-web is also detected at intake and locked into MASTER-PLAN.md; it decides whether the post-ship verifier is `qa` (web) or `verify` (non-web).

## Entry contract

The orchestrator's **first authoring dispatch is `plan`** via the `author` role, using `writing-plans` when installed or the bundled fallback. Grill is pre-completed `⏭️`.

See [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Confirmed decisions" #1. Any CONTEXT.md / ADR gaps are caught by the Phase 3 run-level doc-sync gate.

| Task | Marked | Note |
|------|--------|------|
| `001-spec` | completed ⏭️ | `⏭️ user-provided` |
| `001-grill` | completed ⏭️ | `⏭️ user-grilled` — orchestrator must not auto-invoke |
| `001-plan` | pending → dispatched | `author` plan dispatch (**ENTRY**) |

The orchestrator never dispatches brainstorming in this mode — the user authored the spec; re-authoring would silently rewrite intent.

## Phase 1 (decompose) is degenerate

[decompose.md](decompose.md) → "Single-task path" produces:

- `MASTER-SPEC.md` — one IN row, the user's spec filename or one-line title; mode = `spec` at the top.
- `MASTER-PLAN.md` — mode = `spec`; `Project type:` `web` or `non-web`; PR shape A unless `--rollup`; skill skips for `brainstorming`.
- `PROGRESS.md` — exactly one row. `spec` column is pre-filled `⏭️ user-provided`; `grill` is pre-filled `⏭️ user-authored input` unless the user explicitly requested an interactive grill.
- `SKIPPED.md` — empty file.
- `items/001-spec.md` — **verbatim copy** of the user's spec input. An explicitly requested interactive grill may refine it in place; autonomous runs preserve it.
- `items/001-plan.md` — **does not yet exist.** It is produced by the `author` plan phase.

## Phase 2 sequence

```
spec (⏭️ pre-completed) → grill (⏭️ pre-completed)
   → plan (author, ENTRY)
   → branch
   → impl (worker)
   → drift (reviewer, bundled prompt)
   → ship (ship: PR + docs + inline review)
   → [(qa ⊕ verify) ‖ pr-review] (reviewer)
   → fix
   → merge
```

| Phase | Skill / dispatch | Verdict file |
|-------|------------------|--------------|
| spec | — (presence-only; user input copied verbatim in decompose) | `items/001-spec.md` |
| grill | ⏭️ pre-completed — user-grilled. No verdict file required. Optional in interactive mode only. | — (absent by design; PROGRESS shows ⏭️) |
| plan | `author` reads the spec; canonical skill or bundled fallback | `items/001-plan.md` |
| branch | `git switch -c` (orchestrator-direct) | none — branch existence checked by [phase-gate.md](phase-gate.md) |
| impl | `worker`; canonical skill or bundled fallback | commit SHA |
| drift | `reviewer` using bundled logic | `items/001-drift.md` (`^Verdict: PASS`) |
| ship | `ship` — opens PR, updates relevant docs, and produces the in-flow review through canonical evidence or direct reviewer fallback | `items/001-ship.md` + `items/001-review.md` |
| post-ship verify | `qa` (web) **XOR** `verify` (non-web). Never both | `items/001-qa.md` OR `items/001-verify.md` |
| pr-review | `code-review` against the open PR or a direct `reviewer` fallback | `items/001-pr-review.md` |
| fix | `worker` if any of the 3 post-ship verdicts FAIL | re-dispatches only failed verifiers |
| merge | `gh pr merge --squash --delete-branch` (Mode A) | merge commit SHA |

## Post-ship gate (identical to cases 1 and 3)

```
                  ┌──────────────────────────────────┐
                  │  qa  ⊕  verify  ‖  pr-review     │
                  │  (web)  (non-web)  (code-review)│
                  └──────────────────────────────────┘
```

`qa` and `verify` are **mutually exclusive** — web → `qa`, non-web → `verify`, decided by the project-type flag in MASTER-PLAN.md. Exactly one runs per item, never both. Plan decision #10. See [qa.md](qa.md) (web-only) and [verify.md](verify.md) (non-web-only).

## Review captured inline by `ship`

Plan decision #11. `ship` owns PR creation, relevant documentation updates, and the in-flow review artifact. Capture canonical review evidence when the installed skill provides it; otherwise run a direct `reviewer` fallback inside the ship phase. Write the result to `items/001-review.md`. **No separate review task.** See [ship.md](ship.md) → "Capturing `ship`'s built-in review" and [review.md](review.md).

If `ship` halts before opening the PR with "review surfaced P0/critical issues", the `001-ship` task fails and [triage-fix.md](triage-fix.md) consumes the findings before the PR is opened.

## `code-review` runs as a distinct downstream phase

Plan decision #12. PR review is **not** captured by `ship` — it runs as its own state against the open PR, using canonical `code-review` or a direct `reviewer` fallback, and writes `items/001-pr-review.md`. It has a different surface and timing from the in-flow review produced inside ship. See [pr-review.md](pr-review.md).

## No `gstack-*` fallbacks

Plan decision #13. The "gstack-ship override" and "gstack-qa override" paths are removed. Primary tools are `ship` and `qa`; the only remaining fallbacks are:

- `gh pr create` if `ship` is genuinely unavailable in the environment.
- `verify` substituting for `qa` when the project is non-web (this is the canonical XOR branch, not a "fallback").

`gstack-ship` and `gstack-qa` MUST NOT be dispatched in spec mode.

## Loop exit contract

Identical to case 1's, except grill is pre-completed and its verdict file is absent unless the user explicitly requested the interactive exception. Files required for merge:

- `items/001-spec.md` — presence-only (from decompose).
- *(grill.md absent — PROGRESS shows ⏭️ user-grilled; absence-OK in spec mode)*
- `items/001-plan.md` — presence-only (from the author dispatch).
- `items/001-drift.md` — `^Verdict: PASS`.
- `items/001-ship.md` — first line `PR: https://…`.
- exactly ONE of `items/001-qa.md` (web) or `items/001-verify.md` (non-web) — `^Verdict: PASS`.
- `items/001-review.md` — `^Verdict: PASS|PASS-WITH-NITS` (produced inside ship).
- `items/001-pr-review.md` — `^Verdict: PASS|PASS-WITH-NITS` (canonical or fallback review of the open PR).

The merge gate ([merge.md](merge.md) → "Pre-merge check") checks `^Verdict: PASS|PASS-WITH-NITS` on each of `{drift, ship, (qa|verify), review, pr-review}` plus `spec.md` + `plan.md` presence. Grill verdict is absence-OK in spec mode (PROGRESS shows ⏭️).

## Phase 3 — final validation

[final-validation.md](final-validation.md) → "Single-task runs" path: build / test sanity check + run-level doc-sync + final `verify` smoke. In spec mode, doc-sync is the backstop for documentation gaps because autonomous grill is pre-completed.

## Links

| File | Why it matters in spec mode |
|------|------------------------------|
| [spec.md](spec.md) | Presence-only — phase is pre-completed (user input copied verbatim) |
| [grill.md](grill.md) | Optional (interactive only) — **never auto-invoked** in autonomous runs; grill verdict absent-OK (PROGRESS ⏭️) |
| [plan.md](plan.md) | `author` plan contract |
| [branch.md](branch.md) | `git switch -c` |
| [implement.md](implement.md) | `worker` implementation contract |
| [drift-check.md](drift-check.md) | `reviewer` bundled logic |
| [ship.md](ship.md) | `ship` produces PR + docs + inline review |
| [qa.md](qa.md) | Web-only branch of the post-ship XOR |
| [verify.md](verify.md) | Non-web branch of the post-ship XOR |
| [review.md](review.md) | Inline capture from `ship`; no separate dispatch |
| [pr-review.md](pr-review.md) | Canonical or fallback review of the open PR (distinct downstream phase) |
| [triage-fix.md](triage-fix.md) | Consumes the 3 post-ship verdicts |
| [merge.md](merge.md) | Pre-merge check; grill verdict absence-OK in spec mode (⏭️ pre-completed) |
| [phase-gate.md](phase-gate.md) | Grill verdict is absence-OK in spec mode (PROGRESS ⏭️); all other artifacts required |
| [final-validation.md](final-validation.md) | Single-task path |
| [subagent-prompts.md](subagent-prompts.md) | Grill, plan, impl, drift, qa/verify, pr-review templates |
