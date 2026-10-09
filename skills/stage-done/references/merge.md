# Steps 4–5 — Merge the stage in the same checkout

## Step 4 — Protected-base guardrail (runs FIRST)

Before merging anything, check what the stage PR is based on:

```bash
BASE=$(gh pr view <PR#> --json baseRefName -q .baseRefName)
```

### The protected list for this skill

`stage-done` uses its **own** list — deliberately narrower than
[`autodev/references/protected-branches.md`](../../autodev/references/protected-branches.md).
They diverge because the risk profiles differ: autodev merges unattended, `stage-done` always
runs with the user present. Do not "reconcile" the two; the difference is the point.

A branch is protected here **only** if it is a versioned mainline:

```
^m[0-9]{4}$        # m2021, m2608, m2609, m2610, …  (case-insensitive)
```

Everything else is mergeable, **including `main` and `master`** — in these repos the real
mainline is the `m`-series, not `main`. Also not protected here: `develop`, `staging`, `prod`,
`production`, `release/*`, `hotfix/*`, and the repo's `gh`-reported default branch. The
topology check below is what guards those.

```bash
echo "$BASE" | grep -qiE '^m[0-9]{4}$' && echo PROTECTED || echo allowed
```

In this skill the rule is stricter than autodev's: a stage PR **must** target the integration
branch. If `$BASE` is protected:

- **Refuse the merge.** Leave the PR open.
- Tell the user plainly: the stage PR is based on `<BASE>`, which is a versioned mainline — a
  stage PR should target the integration branch.
- Offer the fix (`gh pr edit <PR#> --base <integration>`) but **do not run it**. Retargeting a PR
  changes what gets reviewed; that is the user's call.
- Skip to step 6 so the handoff still records the state accurately, then stop. Do not print a
  next-stage prompt — the stage did not close.

Never bypass with `--admin`, never disable branch protection, never edit the base yourself to
dodge the check.

### Step 4a — Topology check (now the primary guard)

With the protected list narrowed to the `m`-series, **this** is what catches a mis-based stage
PR. Run it even when the protected check said "allowed":

```bash
[ "$BASE" = "<integration>" ] || echo "TOPOLOGY ERROR: base is $BASE, expected <integration>"
```

A stage PR whose base is anything other than the integration branch resolved in step 0 is a
topology error — **stop on it, protected or not**. That covers `main`, `master`, `develop`,
`release/*` and every other name the narrowed list no longer flags: none of them are the
integration branch, so all of them stop here. Report it exactly as in the bullets above (leave
the PR open, offer `gh pr edit --base` without running it, skip to step 6, no next-stage prompt).

The only way a merge proceeds is `$BASE == <integration>` **and** `$BASE` is not an `m`-series
branch. The second condition catches the case where the integration branch itself *is* a
versioned mainline — which would mean the whole workstream was set up directly on a mainline,
and is worth refusing loudly.

## Step 4b — Merge

Gates passed and the user confirmed at step 3:

Immediately before `gh pr merge`, inspect repository status and active-task ownership. Stop if
changes are foreign or unowned, or if ownership is unknown.

```bash
gh pr merge <PR#> --squash --delete-branch
```

Immediately before `git switch`, repeat the status and active-task ownership gate. Stop on
foreign, unowned, or unknown ownership.

```bash
git switch <integration>
```

Immediately recheck repository status and active tasks after switching, before `git pull` or any
further branch/index operation. Stop if foreign or unowned changes appear. When ownership is
unknown, stop and resolve it before continuing.

```bash
git pull
```

`--squash` keeps the integration branch's history one-commit-per-stage, which is what makes the
final integration→base PR readable. `--delete-branch` removes the **stage sub-branch only**.

Override the strategy only if the user asked for something else, or the repo's PR settings
forbid squash — in which case use what the repo allows and say which you used.

### Merge conflicts

If the merge fails on conflict, do **not** open a new PR:

1. `git switch <stage-branch>`
2. `git fetch origin && git rebase origin/<integration>` (or `git merge`, per repo convention)
3. Resolve, re-run the step 1 automated checks — a conflict resolution invalidates the
   verification you just did
4. Push, retry `gh pr merge`

If the conflicts aren't mechanical, stop and hand back with the conflicting paths listed.

## Step 5 — Reuse the same checkout

Switch the same persistent project checkout to the integration branch. No separate integration
or stage worktree is required or created. A legacy `kept worktree` field may be read when
present, but never makes creating one a requirement.

Delete only the merged stage sub-branch. Do not remove an existing worktree or delete the
integration branch as part of stage closure.

If a temporary verification worktree was used by an existing verified runner, record its path,
owner, and lifetime; capture `git worktree list` inventories before and after cleanup on success
and failure; report leftovers.

Confirm the state before moving on:

```bash
git branch --show-current      # expect: <integration>
```

You must be standing on the integration branch in the same checkout with the stage's work
merged in.
