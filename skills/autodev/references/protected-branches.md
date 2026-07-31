# Protected Branches — Never Auto-Merge

A standing rule that overrides every other phase: autodev never merges anything into a protected branch unless the user, in this turn, explicitly said to.

This is the single most important safety invariant in the skill. If you are unsure, do NOT merge — leave the PR open and document the situation in PROGRESS.md.

## Protected branch list

A branch name matches "protected" if **any** of the following is true:

- Exact match (case-insensitive) against: `main`, `master`, `trunk`, `develop`, `dev`, `prod`, `production`, `staging`, `qa`
- Versioned mainlines matching `^m\d{4}$` (e.g. `m2021`, `m2022`, `m2023`) — many monorepos use yearly main branches
- Versioned mainlines matching `^v\d+(\.\d+)*$` (e.g. `v1`, `v2.5`)
- Prefix match: `release/*`, `releases/*`, `hotfix/*`, `stable/*`
- The repo's default branch as reported by `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` — even if the name isn't in the list above (some orgs use `latest`, `prod-main`, etc.)

When in doubt, treat the branch as protected. Adding a branch to the protected set is cheap; removing it after an accidental merge is expensive.

## Explicit-opt-in detection

Auto-merging into a protected branch requires an **explicit, unambiguous** statement from the user **in the turn that invoked this skill** (not in a prior turn, not inferred from project conventions). All of these qualify:

- "merge to main" / "merge into main" / "merge onto main"
- "land on main" / "land in main" / "land to main"
- "ship to main" / "ship into main"
- "push to main" (when context is clearly about merging, not git push)
- Same phrases with `master`, `m2021`, or any other concrete protected name in place of `main`
- "auto-merge into <protected>" / "go ahead and merge into <protected>"

These do NOT qualify (treat as no opt-in):

- "the base branch is main" — describes the repo, not a merge instruction
- "this is for main eventually" — future intent
- "merge it" / "ship it" / "land it" — target unspecified; default to feature branch
- "deploy to prod" — deployment ≠ merge
- Mentions of main inside the spec/plan/backlog file content — only the user's invocation message counts

If the user's invocation message is ambiguous about the target, the answer is **no opt-in**. Default to the safe path: synthesize a feature branch (see below).

## Synthetic feature branch

When no feature branch is identifiable from the environment AND the user has NOT opted into a protected-branch merge, **do not** fall back to a protected branch. Create one:

```
git switch -c autodev/<run-slug>-feature <default-branch>
git push -u origin autodev/<run-slug>-feature
```

- `<run-slug>` matches the run dir slug (see [decompose.md](decompose.md) → "Naming the run dir")
- `<default-branch>` comes from `gh repo view --json defaultBranchRef -q .defaultBranchRef.name`
- All sub-branches PR into this synthetic feature branch
- The synthetic branch itself remains open at the end of the run — the user decides if and when to PR it into a protected branch

Log the synthesis in PROGRESS.md so the user can see it on resume.

## Pre-merge guardrail (mandatory check)

Before every `gh pr merge`, regardless of phase, run this check:

1. Get the PR base: `gh pr view <PR#> --json baseRefName -q .baseRefName`
2. If the base matches the protected list:
   - If the user explicitly opted in this turn → proceed
   - Otherwise → **abort the merge**. Update PROGRESS.md merge column to ⛔ with reason `protected-base: <branch>`. Leave the PR open. Continue to the next item.
3. If the base is non-protected → proceed normally

Never bypass this check with `--admin`, never edit the PR base mid-merge to dodge it, never disable branch protection. If the user wanted protected merges, they would have said so.

## Final-validation phase

Phase 3 ([final-validation.md](final-validation.md)) operates **on the feature branch**, not on a protected branch.

Phase 3's close-out **does open a PR** from the feature branch into the default branch (see [final-validation.md](final-validation.md) → "Feature-branch PR"). That PR is **opened, not merged** — opening is always safe (it's a review surface, not a state change). Auto-merging into a protected branch still requires the explicit-opt-in rule above. The PR sits open until the user reviews and lands it themselves.

## Reporting at close-out

In the PROGRESS.md final status block, always state:

```
Feature branch: <branch-name>
Merged into protected branch: no (left open for user review)
```

…even when this is the default outcome. Making it explicit reassures the user that nothing slipped past the guardrail.
