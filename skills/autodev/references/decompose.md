# Phase 1 — Decompose & Write to Disk

Goal: lay down every artifact that future phases (and a fresh session) depend on.

This phase runs in all 3 modes (backlog, spec, plan), but the **decomposition work** itself is only meaningful in backlog mode. Spec and plan modes produce a degenerate version of the same artifacts (one IN row, empty SKIPPED) — see "Single-task path" below.

(See [mode-plan.md](mode-plan.md), [mode-spec.md](mode-spec.md), [mode-backlog.md](mode-backlog.md) for the per-mode operating contracts.)

## Naming the run dir

Each run gets its own dated directory so concurrent or sequential runs never collide.

- **Format:** `<YYYY-MM-DD>-<slug>/` — ISO date (zero-padded) plus a kebab-case slug describing the work
- **Slug derivation** (in priority order):
  1. User-provided name (e.g. `/autodev refine-code …`)
  2. Otherwise, derive a 2-4 word kebab-case summary from the intake's intent — `refine-code`, `auth-refactor`, `backlog-cleanup`, `fix-onboarding-flow`. Read the input first; don't just use the filename if the content tells a clearer story
  3. Final fallback: filename stem (`BACKLOG.md` → `backlog`) or `run`
- **Slug rules:** lowercase, kebab-case, ASCII only, ≤ 30 chars, no leading digit
- **Collision:** if `<date>-<slug>/` already exists today, append `-2`, `-3`, …
- **Location:** always `docs/<run-dir>/`. If `docs/` does not exist, create it first
- **Active-run pointer:** `.autodev-current` at the repo root holds the active run dir path. Written in Phase 0, deleted at the end of Phase 3

Throughout this skill, `<run-dir>` refers to this directory.

## Directory structure

```
<run-dir>/
  MASTER-SPEC.md       — scope decisions for all items (IN/OUT with rationale)
  MASTER-PLAN.md       — phase ordering, branch strategy, workflow rules
  PROGRESS.md          — live tracker (updated after every step)
  SKIPPED.md           — out-of-scope items with reasons
  items/
    <id>-spec.md       — per-item spec (one per IN-scope item, written via spec phase)
    <id>-plan.md       — per-item plan (written just-in-time before impl)
```

## Naming conventions

- `<id>` — zero-padded ordinal from input order (`001`, `002`, …)
- `<branch-prefix>` — `autodev/<slug>-` reusing the same slug as the run dir. Example: run dir `2026-05-17-refine-code/` → branches `autodev/refine-code-001`, `autodev/refine-code-002`, …. Folder and branch names stay aligned.

## Required contents

- **MASTER-SPEC.md** MUST list every item from the input and classify each as IN-scope or OUT-scope. No silent omissions. OUT classifications go to SKIPPED.md with one paragraph each: blocker + recommended unblock path. Record the detected **mode** (backlog / spec / plan) at the top of the file so a fresh session knows which loop variants to apply.
- **MASTER-PLAN.md** MUST record the detected mode and the per-mode skill skips that apply (see [spec.md](spec.md) and [plan.md](plan.md)). It MUST also record the **PR shape** — `PR shape: A` (default, per-item PRs) or `PR shape: B` (bundled, `--rollup` opt-in). Detect Mode B only if the user's invocation this turn contained `--rollup` or an unambiguous synonym ("one PR for everything", "bundled PR", "single PR for the feature"). Default to Mode A in every other case. The mode is locked once written — no mid-run switches. See [../SKILL.md](../SKILL.md) → "PR shape: Mode A vs Mode B".
- **PROGRESS.md** MUST have one row per IN-scope item with columns: spec / grill / plan / branch / impl / drift / PR / QA / verify / review / pr-review / fix / merge. Use ⏳ / 🔄 / ✅ / ⚠️ / ⏭️ / ⛔. Pre-fill only genuinely skipped authoring phases with ⏭️. Backlog mode runs grill automatically. PR review is never pre-skipped; use the direct reviewer fallback when the canonical skill is absent.

## PROGRESS.md evidence cells (mandatory)

**A bare ✅ is not enough.** Each ✅ cell MUST embed a concrete artifact that can be verified mechanically. This is the structural backstop against the "I'll just mark it ✅ — it looked good" failure mode (see [red-flags.md](red-flags.md)).

| Column | ✅ cell format | Evidence (verified by [phase-gate.md](phase-gate.md)) |
|--------|---------------|-------------------------------------------------------|
| spec | `✅` (link to `items/<id>-spec.md` under the table) | Spec file exists with Goal + Acceptance criteria |
| grill | `✅` with path `items/<id>-grill.md` under the table | Verdict file exists with `^Verdict: PASS`; spec-refinement + doc commit exists |
| plan | `✅` (link to `items/<id>-plan.md`) | Plan file exists with verification commands |
| branch | `✅ <branch-name>` | `git rev-parse --verify <branch>` exits 0 |
| impl | `✅ <commit-sha-short>` | Commit reachable from `<branch>` |
| drift | `✅` with path `items/<id>-drift.md` under the table | Verdict file exists with `^Verdict: PASS` (FAIL must have routed through triage-fix before ship) |
| PR (ship) | `✅ #<PR#>` with full URL under the table | `items/<id>-ship.md` exists with `PR: https://…` first line; in Mode A, `gh pr view <branch>` matches |
| QA | `✅` with path `items/<id>-qa.md` under the table | Verdict file exists; `grep -q "^Verdict: PASS"` succeeds |
| verify | `✅` with path `items/<id>-verify.md` under the table | Verdict file exists with `^Verdict: PASS`; cites entry point + observed evidence |
| review | `✅` with path `items/<id>-review.md` under the table | Verdict file exists; source is canonical ship evidence or direct reviewer fallback inside ship |
| pr-review | `✅` with path `items/<id>-pr-review.md` under the table | Verdict file exists with PASS / PASS-WITH-NITS; cites a comment URL or direct fallback evidence |
| fix | `✅ <N> rounds` | Latest 3 post-ship verdicts ({QA\|verify} + review + pr-review) all satisfy the loop exit contract — exactly one of QA or verify per the project-type XOR (see [qa.md](qa.md), [verify.md](verify.md)) |
| merge | `✅ <merge-commit-sha-short>` | `gh pr view <PR#> --json state` shows MERGED |

**If the evidence is missing, the cell stays ⏳ or 🔄 — do not write ✅ on hope.** This is the structural form of the [red-flags.md](red-flags.md) self-check: "what URL am I about to write into the evidence cell?" If you can't answer, you can't write ✅.

A ⛔ cell records a refused gate (e.g. protected-base abort) with the reason inline. ⚠️ records a soft failure (FAIL verdict) that the fix loop is still chewing on.

## Single-task path (spec / plan modes)

When mode is **spec** or **plan**, this phase still runs — but produces a degenerate version of the artifacts:

- `MASTER-SPEC.md` records the single IN-scope item (filename or one-line title from intake). No OUT items. Note the detected mode at the top.
- `MASTER-PLAN.md` notes which canonical skills will be skipped per mode. **Per-mode skip differences are explicit:** only **plan mode** skips both brainstorming AND writing-plans (user supplied both spec stub and plan). **Spec mode runs writing-plans** — only the spec-authoring step is short-circuited by the verbatim copy. Spec mode pre-completes grill ⏭️ alongside spec. Neither single-task mode performs the case-3 backlog-level decomposition (degenerate N=1).
- `PROGRESS.md` has exactly one row. For spec mode, the `spec` column is pre-filled with ⏭️ (user-provided). For plan mode, both `spec` and `plan` columns are pre-filled with ⏭️ (user-provided), and the `grill` column is also pre-filled ⏭️ (see "Required contents" above).
- `SKIPPED.md` exists but is empty (or omitted — but keeping the empty file simplifies resumability code paths).

### Single-task path: plan mode

Mode contract: see [mode-plan.md](mode-plan.md) for the full phase contract.

- Copy the user's plan verbatim to `items/001-plan.md`.
- Write a 5-line `items/001-spec.md` stub capturing the goal inferred from the plan (Goal / Acceptance / Constraints — one line each, marked "(inferred from plan)") so QA and review have *something* to match the impl against.
- **Spec-stub amendment rule:** before committing the stub, the orchestrator MUST copy the plan's verification points into the stub's `Acceptance criteria:` line. See [mode-plan.md](mode-plan.md) for the mandatory amendment contract — the stub is unusable for downstream verification without it.
- Grill is skipped in plan mode (the 5-line stub does not contain decisions worth grilling — see "Required contents" above).

### Single-task path: spec mode

Mode contract: see [mode-spec.md](mode-spec.md) for the full phase contract.

- Copy the user's spec verbatim to `items/001-spec.md`.
- Grill is **pre-completed** in spec mode — the grill column is ⏭️ alongside spec. The orchestrator must not dispatch grill autonomously; unilaterally grilling a user-authored spec would silently rewrite their intent. If the user wants grill, they invoke it explicitly in interactive mode.
- Plan-authoring (`items/001-plan.md`) is produced by the plan phase, NOT pre-written in this single-task copy step.
- `MASTER-PLAN.md` for spec mode skips brainstorming AND grill (both ⏭️ in autonomous runs). It runs writing-plans. It only skips the case-3 backlog-level decomposition (degenerate N=1).

Do not skip these copies — committing the user's input into the run dir is what makes the run resumable from disk.

The loop body in Phase 2 still iterates once and applies the per-mode skill skips described in [mode-spec.md](mode-spec.md) and [mode-plan.md](mode-plan.md).

## Dependency-scan step (backlog mode only)

**Dependency-scan step (backlog mode).** After writing MASTER-SPEC.md and PROGRESS.md, before Phase 2, dispatch the `scout` role using [subagent-prompts.md](subagent-prompts.md) → "Dependency scan". If delegation is unavailable, the orchestrator performs the same read-only scan. Lock the approved ordering into MASTER-PLAN.md's `Item order:` line. See [mode-backlog.md](mode-backlog.md).

## Commit the design artifacts

Commit the entire `<run-dir>/` to the feature branch directly before starting the loop. Push. This snapshots the plan publicly. Do NOT commit `.autodev-current` — it's session-local state.

## Why upfront, not just-in-time

- MASTER-SPEC is a contract with the user about which items will get done — they can correct misclassification before any code lands
- PROGRESS is the resume point (see [resumability.md](resumability.md)) — without it on disk, a session-killer loses all state
- Committing now means the audit trail survives even if you crash before the first merge
