# Step 13: Commit (bisectable chunks)

## Stage everything

```bash
git status
```

If there are uncommitted changes (from earlier steps: VERSION, CHANGELOG, TODOS, fixes, new tests) AND uncommitted changes from the user's WIP, **commit in logical chunks**, not one monster commit.

## Suggested chunking order

1. **Feature work** (the actual diff that triggered shipping) — commit first
2. **Tests added in step 6** — separate commit: `test: add coverage for <feature>`
3. **Bug fixes from step 8 P0** — separate commit: `fix: <one-line>`
4. **VERSION + CHANGELOG** — single commit: `chore: bump to v<NEW_VERSION>`
5. **TODOS.md update** — fold into the VERSION commit (small) or its own: `chore: update TODOS`

Why chunking matters: `git bisect` works only if each commit is self-contained. A monster commit with feature + tests + version bump can't be bisected.

## Commit message style

Match the repo's existing style. Read `git log <base>..HEAD --oneline` and the 10 most recent commits on `<base>` to see the convention.

Common conventions:
- **Conventional Commits**: `feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`
- **Imperative mood**: "add X" not "added X"
- **No trailing period**
- **Subject ≤ 72 chars**

## Commit body (when needed)

Add a body when:
- The change is non-obvious
- There's important context (linked issue, why now, what was tried)
- Multiple files are touched for a single reason

Skip a body for trivial commits.

## Pre-existing WIP commits

If the user has WIP commits on the branch (look for messages starting with `wip:`, `tmp:`, `checkpoint:`), DO NOT squash unless asked. They're the user's history.

## Run hooks normally

Never pass `--no-verify`. If a hook fails, that's signal — investigate the cause. Common fixes:
- Lint failure → run the linter's auto-fix command, restage, retry the commit
- Type error → fix the type, restage, retry
- Test failure → that's step 5 territory; bail out and re-run from step 5

Do NOT amend pre-existing commits unless the user explicitly asked. Make NEW commits.

Continue to [14-push.md](14-push.md).
