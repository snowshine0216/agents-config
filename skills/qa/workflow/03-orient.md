# Phase 3: Orient

Build a map of the application before exploring deeply.

## Diff-aware scope

On a feature branch, derive priority routes from:

Resolve the base branch, then run `git diff <resolved-base>...HEAD --name-only` from the repository root. Replace `<resolved-base>` before running the command.

Map route files directly, trace changed components to their consumers, map API or controller changes to calling pages, and include pages adjacent to changed styles. See [references/diff-aware-mode.md](../references/diff-aware-mode.md).

## Browser orientation

```bash
"<qa-runner-path>" snapshot
"<qa-runner-path>" console warning
"<qa-runner-path>" network
```

Use the current snapshot to identify navigation, primary calls to action, forms, and critical user paths. Inspect `package.json` or the repository structure for framework hints, then read [references/framework-guidance.md](../references/framework-guidance.md) when relevant.

## Priority list

Order routes and flows by:

1. Changed routes and consumers.
2. Critical paths such as signup, login, checkout, save, and submit.
3. Visually prominent navigation and calls to action.

Always include every directly changed route and flow. Cap only supplemental discovery at 10 routes for Quick and 25 for Standard; include all discovered routes for Exhaustive.

Continue to [04-explore.md](04-explore.md).
