# Step 0: Detect platform and base branch

Detect the git hosting platform from the remote URL. The only base and landing branch is `main`.

## Platform detection

```bash
git remote get-url origin 2>/dev/null
```

- URL contains `github.com` → **GitHub**
- URL contains `gitlab` → **GitLab**
- Otherwise check CLI availability:
  - `gh auth status 2>/dev/null` succeeds → **GitHub** (covers GitHub Enterprise)
  - `glab auth status 2>/dev/null` succeeds → **GitLab** (covers self-hosted)
  - Neither → **unknown** (stop before PR/MR operations; never push directly to `main`)

## Verify the base branch

Resolve `origin` fetch and push URLs using the parser in step 15. Require exactly one fetch URL and one push URL, and require them to normalize to the same host/project before continuing. This automatic workflow does not handle multiple mirror destinations or a separate fork push remote.

Verify that the remote has `main` and that the local remote-tracking ref exists:

```bash
set -euo pipefail
git ls-remote --exit-code origin refs/heads/main
git rev-parse --verify --quiet 'refs/remotes/origin/main^{commit}'
```

If either command fails, stop and report that remote `main` is unavailable. Never substitute the repository default branch, `master`, or another branch. Step 3 fetches `origin/main` again and merges the current remote head before tests; stop if that fetch fails. Set `<base>` to `main` for every subsequent diff, log, fetch, merge, PR, and MR operation. Do not push commits directly to `main`.

## Existing PR/MR target

Before step 1, use the safe request lookup in step 15 and verify its source repository matches the `origin` push destination. If a merged request from that source has source SHA equal to current `HEAD` and targets `main`, inspect the complete worktree and index:

```bash
git status --porcelain --untracked-files=all
```

When the status output is empty, print the merged request URL and merge SHA and finish before step 3; this avoids replaying already-squashed or rebased work. If it is nonempty, report the pending paths and stop without merging or discarding them. If an open request exists for the same source SHA, print both URLs and stop without mutating either request. If the same source SHA was merged into another branch, stop and report its URL and actual target. Stop if request lookup fails or source ownership cannot be verified. If no exact merged request exists, continue to step 1 with normal preflight handling for uncommitted changes. A merged request for an older source SHA cannot be retargeted; treat new commits as new work for `main`.

For an open request, inspect its target branch and source repository. Step 15 may retarget and update only a request whose source repository matches `origin`; ignore or stop on same-name requests from another repository.

## Output

Print `main` as the base branch. Store it as `<base>` and use it in every subsequent base-branch operation.

Continue to [01-preflight.md](01-preflight.md).
