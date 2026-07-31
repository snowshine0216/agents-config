# Step 3: Merge the base branch (BEFORE tests)

Tests must run against the merged state, not the stale feature branch state.

```bash
git fetch origin <base>
git merge origin/<base> --no-edit
```

## Conflict handling

**If merge conflicts arise:**

1. Run `git status` to see conflict files.
2. For each conflict, try simple auto-resolution:
   - `VERSION` file → keep the newer version (will rebump in step 10 anyway)
   - `CHANGELOG.md` → take both, preserve chronological order (newest on top)
   - `package-lock.json` / `yarn.lock` / `pnpm-lock.yaml` / `Cargo.lock` / `Gemfile.lock` → regenerate by running the package manager's lockfile command, not by manual edit
   - `db/schema.rb` (Rails) → keep both `add_column` lines, sort by version
3. If conflicts are complex (logic conflicts, structural changes), **STOP** and print:
   > "Merge conflicts in: <files>. Resolve manually, then re-run `/ship`."

After conflicts are resolved, run `git add <resolved-files>` and `git commit --no-edit` to finish the merge.

## Already up to date

If `git merge` prints "Already up to date" or returns nothing, continue silently.

Continue to [04-test-bootstrap.md](04-test-bootstrap.md).
