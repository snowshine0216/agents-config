# Resumability

A fresh session must be able to resume from disk. All loop state is durable on disk by design — never lose tracker state mid-loop.

## Locating the active run dir

In this order:

1. **Read `.autodev-current` at the repo root** — its contents point to `<run-dir>`
2. **If absent:** glob `docs/\d{4}-\d{2}-\d{2}-*/` containing `MASTER-SPEC.md`. If exactly one match, use it. If multiple, list candidates and confirm with the user.
3. **Backwards compatibility:** if no dated dir exists but a legacy `AUTODEV-LOOP/` is present with `MASTER-SPEC.md`, treat it as the active run dir (read in place, don't rename). For any *new* run, always create a fresh dated dir — don't reuse the legacy folder.

Once located, resume from `<run-dir>/PROGRESS.md` + `MASTER-SPEC.md` + `MASTER-PLAN.md`.

The on-disk layout is identical across all 3 modes (backlog / spec / plan), so the resume code path is the same. Read the `mode:` line at the top of `MASTER-SPEC.md` to know which per-phase skill skips apply (see [spec.md](spec.md) and [plan.md](plan.md)).

## Reading PROGRESS.md state

- Items in ✅ state: **verify the evidence cell** (see [decompose.md](decompose.md) → "PROGRESS.md evidence cells") before trusting the ✅. If the QA column says ✅ but `items/<id>-qa.md` doesn't exist on disk, the prior session falsified the cell — treat the column as ⏳ and re-run that phase. The same applies to grill, drift, verify, and pr-review columns — each has its own verdict file at `items/<id>-<phase>.md`.
- Items in 🔄 state: re-check git for partial work; finish or restart cleanly
- Items in ⚠️ BLOCKED state: re-evaluate; don't blindly retry
- Items in ⏳ state: start at the appropriate phase based on which columns are filled

**The evidence cells are the ground truth.** A bare ✅ without a backing artifact (PR URL, verdict file, commit SHA) means the prior session skipped a gate — re-run that phase, do not trust the column.

**Per-item verdict files to check on resume:** `<id>-grill.md` in backlog mode only (spec and plan modes pre-complete grill ⏭️), `<id>-drift.md`, `<id>-ship.md`, exactly ONE of `<id>-qa.md` (web) OR `<id>-verify.md` (non-web), `<id>-review.md`, `<id>-pr-review.md`. Each required verdict file MUST have a first line matching `^Verdict: (PASS|PASS-WITH-NITS|FAIL)` (ship uses `^PR: https://` as its first-line marker instead). Check `Project type:` in MASTER-PLAN.md to determine which of qa/verify applies.

## Recovery protocol — when git state and tracker disagree

| Situation | Action |
|-----------|--------|
| No run dir found, no `.autodev-current`, but sub-branches exist | Re-derive scope from commit history; compute a fresh `<run-dir>`, write `.autodev-current`, then rewrite MASTER-SPEC and PROGRESS before continuing |
| `.autodev-current` exists but points to a missing dir | Treat as corrupted state; delete pointer, fall through to glob/recovery |
| Sub-branch exists, no PR | Reuse the branch; resume from [drift-check.md](drift-check.md) (if drift verdict missing) then [ship.md](ship.md) (open PR) |
| PR exists, not merged | Inspect the three post-ship verdict files: exactly one of ([qa.md](qa.md) / [verify.md](verify.md)) based on `Project type:` in MASTER-PLAN.md, plus [review.md](review.md) (from ship inline), plus [pr-review.md](pr-review.md). Resume from any missing or FAIL verdict, or [triage-fix.md](triage-fix.md) if all exist but have blockers |
| Merge conflict on Step 9 | Rebase/fix on sub-branch, push, retry merge — do NOT open a new PR |
| `<id>-grill.md` missing in backlog mode | Resume from [grill.md](grill.md); the downstream plan may have been authored against an unrefined spec, so re-check it if grilling changes the spec. Spec and plan modes: grill file is expected to be absent when PROGRESS records the pre-completed ⏭️ state. |
| `<id>-drift.md` missing | Resume from [drift-check.md](drift-check.md) — never skip drift on resume, even if ship + QA already happened |

## Write-after-every-step discipline

`PROGRESS.md` gets updated and committed **immediately after each step**, never batched. A session killer between two batched updates loses the state of every step in the batch.
