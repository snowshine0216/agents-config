# Phase 2 · Step 4.5 — Drift check

Goal: verify the implementation diff matches `items/<id>-plan.md` before opening a PR. This is the gate that protects goal 2 (no plan→impl drift).

## Why a separate phase

The implementation subagent reports under 250 words; that summary cannot enumerate every divergence. Plan→impl drift is the single most common cause of failed code review and re-work — silently absorbing it during ship/QA/review is how items slip through with subtle missing functionality or unauthorized scope.

Drift check independently reconciles the actual git diff against the plan checklist.

## REQUIRED DISPATCH

```
Dispatch(role="reviewer", ...)
```

**No external skill is required.** The `reviewer` reads `items/<id>-plan.md`, runs `git diff <branch>...HEAD`, classifies each plan step and unexplained hunk, and writes the verdict file. See [runtime.md](runtime.md) for role binding.

See [subagent-prompts.md](subagent-prompts.md) → "Drift" for the full template.

## What drift detects

1. **Unimplemented plan steps** — a plan step's expected outcome is not present in the diff.
2. **Divergent approach** — a plan step was implemented but using a different technique than the plan specified.
3. **Scope creep** — diff hunks that aren't covered by any plan step.

## What does NOT count as drift

- Incidental changes from running formatters or linters
- Auto-generated lockfile changes (`package-lock.json`, `Cargo.lock`, `yarn.lock`, etc.)
- Whitespace-only changes
- Changes the plan explicitly delegated to "the impl agent's judgment" (rare; should be flagged in plan upfront)

## Drift resolution paths

When drift is found, the subagent picks per-finding:

| Finding type | Resolution path |
|---|---|
| Small divergence; plan was vague | **Amend the plan inline**: edit `items/<id>-plan.md` to capture the actual approach with a one-line rationale, commit the edit, mark this finding resolved. |
| Significant divergence; plan was specific | Write the finding to `items/<id>-drift.md` for triage. Do not amend the plan to match the code (that hides the drift). |
| Scope creep; safe and incidental | Note in drift file, write Verdict: PASS with the note. |
| Scope creep; functional change outside plan | Write Verdict: FAIL. The triage-fix loop picks this up. |
| Missing functionality | Write Verdict: FAIL. Forces a fix subagent before ship. |

The principle: **amending the plan is legal when the plan was under-specified; amending the plan to match a divergent impl is not.**

## Verdict file (`items/<id>-drift.md`)

First line MUST be `Verdict: PASS` or `Verdict: FAIL`.

```
Verdict: PASS
Role: reviewer
Plan checklist items: <N>
Verified present in diff: <M>
Drift findings:
  - <plan step ref> — <unimplemented | divergent | scope-creep>
    Evidence: <file:line(s) in diff>
    Action: <plan amended inline (commit <SHA>) | accepted with rationale | routed to triage>
```

## Apply `verification-before-completion`

Do not write `Verdict: PASS` unless every plan step was verified against the diff by reading actual diff lines (not inferred from filenames or the impl subagent's report). The iron law: evidence before claims.

## Red flags

| Thought | Reality |
|---------|---------|
| "Impl agent said it implemented everything, trust it" | The impl agent's 250-word summary cannot prove every plan step landed. Read the diff. |
| "Step 4 wasn't done but it was minor, ignore" | "Minor" plan steps are still plan steps. Either amend the plan (write down why it was skipped) or fix the impl. Silent skip = drift. |
| "Diff has extra files, must be tooling" | Confirm. Lockfiles and formatter output are incidental; new source files are scope creep. |
| "I'll just check the file list, not the hunks" | Filename-level checks miss divergent implementations. Read the actual diff lines. |

## Output

1. Verify `<run-dir>/items/<id>-drift.md` exists and `grep -qE "^Verdict: (PASS|FAIL)"` succeeds.
2. If PASS → update PROGRESS.md Drift column to ✅; proceed to [ship.md](ship.md).
3. If FAIL → update PROGRESS.md Drift column to ⚠️; route through [triage-fix.md](triage-fix.md) before [ship.md](ship.md). Do not open a PR with unresolved drift findings.
4. Mark `<id>-drift` complete in PROGRESS.md after the verdict exists; mirror it to the runtime task API when available.
