# Step 14: Push

## Already-committed stage candidate

When the packet binds an existing candidate, use `CANDIDATE_SHA`. Before any push, rerun the
literal read-only `step13Hook.argv` from its packet cwd and require the same typed `verified`
result, exact `HEAD`, tracked-source digest, receipt and captured-result bytes, framed evidence
digest, and clean state. Require the remote to be exactly `origin`, its URL/configuration to be the
approved destination, and the destination ref to be exactly `refs/heads/$STAGE_BRANCH`. Inspect
push configuration for unexpected extra refspecs, mirror/matching pushes, or destination rewrites;
stop before push if any could alter the destination or add another ref.

If the remote stage ref already equals the verified SHA, skip the push command but perform the post-push checks. Otherwise use one explicit refspec with hooks enabled:

Immediately before push, require the bundled writer-lease `guard --boundary push` to verify the
exact token, identities, active task, and reviewed status. Any nonzero result stops before the
remote mutation.

```bash
git -c push.followTags=false push origin "$CANDIDATE_SHA:refs/heads/$STAGE_BRANCH"
```

Do not use the docs-only hook bypass for this route. On non-fast-forward, hook failure, or any push error, stop; a rebase, repair commit, or retry against a changed candidate needs fresh evidence, acceptance, and gate. After success or an identical-remote skip, rerun the exact helper and require unchanged local `HEAD`, tracked-source digest, receipt, captured result, and evidence bytes. Query the remote stage ref's OID and require it to equal the verified SHA. A successful pre-push hook that changed local tracked or ignored evidence bytes blocks before PR. Continue to step 15 only after these checks pass.

For every other packet and ordinary shipping, use the existing route below. Every packet-declared
comment, installation, receipt, result, artifact, and captured gate-result binding remains part of
the helper's boundary check.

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

Immediately before either ordinary push command, require the writer-lease `guard --boundary push`
with a fresh reviewed repository-state digest. A nonzero guard stops before remote mutation.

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
| Non-fast-forward | stop without rebasing or pulling; release/return the lease and start fresh candidate preparation against the changed remote |
| Permission denied / 403 / Repository not found | if origin is `snowshine0216/*` and `SELF_GITHUB_PERSONAL_ACCESS_TOKEN` is set, correct command-scoped credentials, recapture repository state, pass a fresh push guard, and retry once. Otherwise release/return and report the auth blocker |
| Pre-push hook failed | stop this invocation, release/return the lease, and route any fix through fresh candidate preparation, tests, review, and a new commit/push guard |

For every staged packet, a non-fast-forward, hook failure, rebase need, repair commit, or changed
candidate stops this route and returns to candidate preparation, tests, review, evidence,
acceptance, and the exact gate. The ordinary handlers above never waive staged revalidation.

## What NOT to do

- **Never force-push** unless explicitly asked. Especially not on shared branches.
- **Never push with `--no-verify`** outside the narrowly defined docs-only
  pre-push exception above — hooks exist for a reason.
- **Never push to the base branch directly** — `/ship` is for feature branches only.

Continue to [15-create-pr.md](15-create-pr.md).
