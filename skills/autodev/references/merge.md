# Phase 2 · Step 9 — Merge

Goal: land the PR into the feature branch, clean up, and advance the tracker.

## Forbidden shortcut

`git merge <sub-branch>` from the feature branch is **forbidden** as a substitute for `gh pr merge`. This phase exists because the merge is the gate — landing the work directly with `git merge` skips the protected-base check, the PR-exists check, the QA verdict check, and the review verdict check. All four are mandatory below. If you find yourself reaching for `git merge` "to save a step", re-read [red-flags.md](red-flags.md) and [phase-gate.md](phase-gate.md).

## Pre-merge check (mandatory order — do not skip)

The merge cannot proceed until **all of the following** gates pass in order. A single failure aborts the merge and either loops back to the upstream phase or records an environmental stop.

### 1. Protected-base guardrail — runs FIRST, before anything else

Before reading comments, before checking CI, before anything: verify the PR's base branch is not a protected branch.

```
BASE=$(gh pr view <PR#> --json baseRefName -q .baseRefName)
```

Check `$BASE` against the protected list in [protected-branches.md](protected-branches.md). If it matches (`main`, `master`, `m2021`/versioned mainlines, `develop`, `dev`, `prod`, `production`, `staging`, `release/*`, `hotfix/*`, or the repo's default branch):

- **If the user's invocation this turn contained an explicit opt-in** (`"merge to main"`, `"land on master"`, `"merge into m2021"`, etc — see [protected-branches.md](protected-branches.md) → "Explicit-opt-in detection"): proceed to step 2.
- **Otherwise: abort the merge.** Update PROGRESS.md merge column to ⛔ with reason `protected-base: <BASE>` and a note that the PR is being left open for the user to review. Skip to "Loop" below — do not merge, do not retry, do not change the PR base. Continue to the next item.

Do not bypass this with `--admin`, do not disable branch protection, do not edit the PR base to dodge the check. If the user wanted a protected merge, they would have said so.

### 1b. PR-exists check

First the on-disk artifact:

```
test -f <run-dir>/items/<id>-ship.md
grep -q "^PR: https://" <run-dir>/items/<id>-ship.md
```

Both MUST succeed. If the ship artifact is missing, the ship phase never ran — loop back to [ship.md](ship.md). Local merge as a workaround is forbidden — see "Forbidden shortcut" above.

Then the live PR check (skip in Mode B for items after the first — the rollup PR URL is shared):

```
gh pr view <branch> --json url,state -q .url
```

In Mode A this MUST return a non-empty URL. In Mode B (`--rollup`), the per-item PR is the rollup PR — verify the URL in `items/<id>-ship.md` matches the rollup PR URL recorded in MASTER-PLAN.md. If they diverge, abort the merge and reconcile.

### 1c. Upstream artifact checks (grill + drift)

Two upstream verdict files must exist before any post-ship verifier check:

```
# Grill verdict (backlog mode only — pre-completed ⏭️ in spec and plan modes)
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi

# Drift verdict (all modes)
test -f <run-dir>/items/<id>-drift.md
grep -q "^Verdict: PASS" <run-dir>/items/<id>-drift.md
```

Both MUST succeed. Missing grill verdict (in backlog mode) → loop back to [grill.md](grill.md). In spec and plan modes, `<id>-grill.md` is expected to be absent (⏭️ pre-completed — absence is OK). Missing or FAIL drift verdict → loop back to [drift-check.md](drift-check.md) and then [triage-fix.md](triage-fix.md). "The spec looked clear" and "the impl matched my read of the plan" are not verdicts.

### 1d. Three post-ship verifiers (qa XOR verify + review + pr-review)

Exactly one of qa or verify exists per item, based on the `Project type:` line in `<run-dir>/MASTER-PLAN.md`. Read it first, then verify the correct set:

```
# Determine project type
project_type=$(grep -E '^Project type:' <run-dir>/MASTER-PLAN.md | awk '{print $3}')

# QA XOR Verify — web → qa.md; non-web → verify.md; never both
if [ "$project_type" = "web" ]; then
  test -f <run-dir>/items/<id>-qa.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-qa.md
  test ! -f <run-dir>/items/<id>-verify.md   # web project MUST NOT have a verify verdict
else
  test -f <run-dir>/items/<id>-verify.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-verify.md
  test ! -f <run-dir>/items/<id>-qa.md       # non-web MUST NOT have a qa verdict
fi

# Review (produced inside ship by canonical evidence or direct reviewer fallback)
test -f <run-dir>/items/<id>-review.md
grep -qE "^Verdict: (PASS|PASS-WITH-NITS)" <run-dir>/items/<id>-review.md

# PR review (code-review — distinct downstream phase on the open PR)
test -f <run-dir>/items/<id>-pr-review.md
grep -qE "^Verdict: (PASS|PASS-WITH-NITS)" <run-dir>/items/<id>-pr-review.md
```

All commands MUST succeed. If the qa/verify file is missing, that verifier never ran — loop back to its phase. If both `<id>-qa.md` AND `<id>-verify.md` exist for the same item, that is a gate error (the orchestrator dispatched the wrong verifier — check MASTER-PLAN.md `Project type:` and correct before merging). If any verdict is FAIL or contains blockers/latent bugs/high-confidence bugs, loop back to [triage-fix.md](triage-fix.md). "I ran `npm test` and it was green" is not a QA verdict; "the diff looked clean" is not a review verdict; "ship already reviewed, code-review is redundant" is the rationalization this gate exists to prevent.

### 2. PR comments

Always read PR comments before merging — humans and bots may have left review feedback that wasn't in your dispatched review.

```
gh pr view <PR#> --comments
gh api repos/<owner>/<repo>/pulls/<PR#>/comments   # inline review comments
```

If reviewers left actionable feedback not already addressed, treat as findings: send back through [triage-fix.md](triage-fix.md) → fix → push → re-check. Cosmetic comments: reply briefly, then ship.

## Merge

Once all gates above pass AND all comments resolved AND QA/review are green:

**Mode A (per-item PRs — the default):**

```
gh pr merge <PR#> --squash --delete-branch
git checkout <feature-branch>
git pull
```

Squash + delete-branch is the default — keeps the feature branch history clean and reclaims sub-branch names. Override only if the user explicitly asked for a different merge strategy.

**Mode B (bundled PR — `--rollup` opt-in):**

```
git switch <feature-branch>
git pull
git merge --no-ff <sub-branch> -m "merge <id>: <one-line summary>"
git push
git branch -d <sub-branch>           # local only; sub-branch was never pushed in Mode B
```

`--no-ff` is required — it preserves the per-item commit boundary so the rollup PR's review history shows the items distinctly. Do NOT fast-forward.

In both modes, the four pre-merge gates above are mandatory. The fact that Mode B uses local `git merge` does NOT exempt it — see [../SKILL.md](../SKILL.md) → "PR shape: Mode A vs Mode B". If you're tempted to skip ship/QA/review verdict files because "it's just a local merge," re-read [red-flags.md](red-flags.md).

## Merge conflicts

If `gh pr merge` fails with a conflict, do NOT open a new PR:

1. `git switch <sub-branch>`
2. `git fetch origin && git rebase origin/<feature-branch>` (or `git merge`, project-dependent)
3. Resolve conflicts, run tests, push
4. Retry `gh pr merge`

See [resumability.md](resumability.md) for the full recovery matrix.

## Update tracker

Immediately after the merge succeeds:

- PROGRESS.md merge column → ✅ with the merge commit SHA recorded in the evidence cell (see [decompose.md](decompose.md) → "PROGRESS.md evidence cells")
- Mark `<id>-merge` complete in PROGRESS.md only after every artifact gate passes. Mirror completion into the runtime task API when available; if it reports an open blocker, stop and reconcile the skipped phase.
- Commit the PROGRESS.md update to the feature branch (do NOT batch — a session killer between merges loses state)
- Push

## Loop

Proceed to the next IN-scope item, starting from [spec.md](spec.md). After all items are done (or BLOCKED), go to [final-validation.md](final-validation.md).
