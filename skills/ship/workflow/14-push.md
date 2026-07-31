# Step 14: Push

## Check tracking

```bash
git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null
```

- If output shows a remote tracking branch → already tracking, use `git push`.
- If exit code != 0 → first push, use `git push -u origin HEAD`.

## Push

```bash
git push        # if tracking
# OR
git push -u origin HEAD   # first push
```

## Idempotency

If the local branch is identical to remote (`git status` shows "Your branch is up to date with 'origin/<branch>'"), skip the push silently.

## Push errors

| Error | Handler |
|-------|---------|
| Non-fast-forward (someone pushed in between) | run `git pull --rebase origin <branch>`, resolve conflicts if any, re-run push |
| Permission denied / 403 | stop, print the error, ask user to check git remote / auth |
| Pre-push hook failed | fix the issue, re-commit if needed, retry |

## What NOT to do

- **Never force-push** unless explicitly asked. Especially not on shared branches.
- **Never push with `--no-verify`** — hooks exist for a reason.
- **Never push to the base branch directly** — `/ship` is for feature branches only.

Continue to [15-create-pr.md](15-create-pr.md).
