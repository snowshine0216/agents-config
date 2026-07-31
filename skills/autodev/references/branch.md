# Phase 2 · Step 3 — Create Sub-Branch

Goal: cut a fresh sub-branch off the feature branch for this item only.

## Command

```
git switch -c <branch-prefix>-<id> <feature-branch>
```

- `<branch-prefix>` is `autodev/<slug>-` where `<slug>` matches the run dir slug (see [decompose.md](decompose.md) → "Naming conventions")
- `<id>` is the zero-padded ordinal (`001`, `002`, …)
- Example: run dir `2026-05-17-refine-code/`, item `002` → branch `autodev/refine-code-002`

## Rules

- **One branch per item, period.** Never reuse a sub-branch across items.
- **Always branched off the feature branch**, never off main, never off another sub-branch — otherwise PR diffs include unrelated work.
- **The feature branch must not be a protected branch** (see [protected-branches.md](protected-branches.md)). If Phase 0 left the feature branch set to a protected name without an explicit user opt-in, stop here and synthesize one (`autodev/<run-slug>-feature`) before cutting any sub-branches.
- If the branch already exists on resume, switch to it instead of re-creating: `git switch <branch-name>`. See [resumability.md](resumability.md) for the full recovery matrix.

## Output

Update PROGRESS.md branch column to ✅. Proceed to [implement.md](implement.md).
