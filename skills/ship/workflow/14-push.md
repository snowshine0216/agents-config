# Step 14: Push

## Codex routing gate

For Codex, update the routing record to the actual final `HEAD`, including any version/changelog commit after review. Refresh affected checks and exact-revision reviews, then run the [model-routing audit](../../../docs/agents/model-routing.md) with the record path. Require a verified receipt whose candidate equals current `HEAD` before pushing. A worker's requested model or self-report is insufficient. This gate supplements the existing writer lease and release checks.

## Check tracking

```bash
git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null
```

- If output shows a remote tracking branch → already tracking, use `git push`.
- If exit code != 0 → first push, use `git push -u origin HEAD`.

## Push

If `origin` is a `snowshine0216/*` repo and `SELF_GITHUB_PERSONAL_ACCESS_TOKEN`
is set, export it for this command only so the work-account credential store
does not 404 a private personal repo:

```bash
export GH_TOKEN="${SELF_GITHUB_PERSONAL_ACCESS_TOKEN:-$GH_TOKEN}"
```

```bash
git push        # if tracking
# OR
git push -u origin HEAD   # first push
```

## Docs-only pre-push exception

When step 1 set `SCOPE_DOCS_ONLY=true` and step 5's lightweight documentation
validation passed, inspect the configured pre-push hook before pushing. If that
hook unconditionally runs the repository's full application suite, the docs-only
fast path may use:

```bash
git push --no-verify              # tracking branch
git push --no-verify -u origin HEAD  # first push
```

Record `Pre-push hook bypassed: docs-only fast path` in the PR test notes. This
exception keeps the shipping gate proportional to the changed surface. It does
not apply to mixed diffs, executable documentation tooling, generated code,
configuration, dependencies, schemas, or any file that failed the docs-only
predicate.

## Idempotency

If the local branch is identical to remote (`git status` shows "Your branch is up to date with 'origin/<branch>'"), skip the push silently.

## Push errors

| Error | Handler |
|-------|---------|
| Non-fast-forward (someone pushed in between) | run `git pull --rebase origin <branch>`, resolve conflicts if any, re-run push |
| Permission denied / 403 / Repository not found | if origin is `snowshine0216/*` and `SELF_GITHUB_PERSONAL_ACCESS_TOKEN` is set, retry once with `GH_TOKEN`/`GIT_CONFIG` pointing at that token (work-account store returns 404 on this private repo). Otherwise stop and ask the user to check git remote / auth |
| Pre-push hook failed | fix the issue, re-commit if needed, retry |

## What NOT to do

- **Never force-push** unless explicitly asked. Especially not on shared branches.
- **Never push with `--no-verify`** outside the narrowly defined docs-only
  pre-push exception above — hooks exist for a reason.
- **Never push to the base branch directly** — `/ship` is for feature branches only.

Continue to [15-create-pr.md](15-create-pr.md).
