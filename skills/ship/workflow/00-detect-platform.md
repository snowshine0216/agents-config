# Step 0: Detect platform and base branch

Detect git hosting platform from the remote URL, then determine the base branch.

## Platform detection

```bash
git remote get-url origin 2>/dev/null
```

- URL contains `github.com` → **GitHub**
- URL contains `gitlab` → **GitLab**
- Otherwise check CLI availability:
  - `gh auth status 2>/dev/null` succeeds → **GitHub** (covers GitHub Enterprise)
  - `glab auth status 2>/dev/null` succeeds → **GitLab** (covers self-hosted)
  - Neither → **unknown** (use git-native commands only)

## Base branch detection

Determine which branch this PR/MR targets, or the repo's default branch if no PR/MR exists.

**If GitHub:**
1. `gh pr view --json baseRefName -q .baseRefName` — if succeeds, use it
2. `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` — if succeeds, use it

**If GitLab:**
1. `glab mr view -F json 2>/dev/null | jq -r .target_branch` — if succeeds, use it
2. `glab repo view -F json 2>/dev/null | jq -r .default_branch` — if succeeds, use it

**Git-native fallback (unknown platform, or CLI commands fail):**
1. `git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's|refs/remotes/origin/||'`
2. If that fails: `git rev-parse --verify origin/main 2>/dev/null` → use `main`
3. If that fails: `git rev-parse --verify origin/master 2>/dev/null` → use `master`
4. If all fail → fall back to `main`

## Output

Print the detected base branch name. Store it as `<base>` and substitute in every subsequent `git diff`, `git log`, `git fetch`, `git merge`, and PR/MR creation command.

Continue to [01-preflight.md](01-preflight.md).
