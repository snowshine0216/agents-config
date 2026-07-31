# Step 1: Pre-flight

Run these checks in parallel (single message, three Bash tool calls):

```bash
git branch --show-current
git status
git diff <base>...HEAD --stat
git log <base>..HEAD --oneline
```

## Rules

1. **If on the base branch itself**, abort:
   > "You're on the base branch. Ship from a feature branch."

2. **Uncommitted changes are always included.** No need to ask — the user said `/ship`, so stage and commit them as part of step 13.

3. **Diff summary**: read `git diff <base>...HEAD --stat`. If 0 lines, abort:
   > "No changes vs base branch. Nothing to ship."

4. **Large diff warning**: if `--stat` shows >500 lines changed or >20 files, print:
   > "Large diff detected (N lines / M files). Consider splitting into smaller PRs after this one."
   But continue — don't block.

## Diff scope detection (for later steps)

Cache these signals — used by steps 6, 8, 10:

```bash
git diff <base>...HEAD --name-only > /tmp/ship-diff-files.txt
```

- `SCOPE_FRONTEND=true` if any file matches `\.(tsx?|jsx?|vue|svelte|css|scss|html)$` and not in `node_modules`
- `SCOPE_BACKEND=true` if any file matches `\.(py|go|rs|java|rb|php|ex|exs)$` or `^(app|server|lib|src/server)/`
- `SCOPE_DB=true` if any file matches `(migrations?|schema\.(rb|sql|prisma))`
- `SCOPE_DOCS_ONLY=true` if EVERY file matches `\.(md|txt|rst)$` or path matches `^(docs|README)`
- `SCOPE_NEW_BINARY=true` if any new file matches `(cmd/.*/main\.go|^bin/|setup\.py|package\.json with new "bin" entry)`

Continue to [02-distribution-check.md](02-distribution-check.md).
