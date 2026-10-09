---
name: ship
description: Run the human-invoked release checklist and merge an eligible reviewed change into main.
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - Agent
  - AskUserQuestion
  - ToolSearch
---

# Ship: Human-Invoked Release Workflow

Run this workflow only after the human explicitly invokes `$ship` or selects Ship from `/skills`. A message about readiness or a desired outcome by itself does not invoke this skill. After invocation, run the shipping checklist automatically, subject to the stop conditions below.

In Codex, read [model routing](../../docs/agents/model-routing.md) at entry. Verify Sol coordination, start the routing run record, and dispatch configured Sol review roles. The final candidate needs a verified native-runtime routing audit before push/PR/merge. This does not transfer writer leases or expand release authority. Other clients retain their existing model controls.

## Do not proceed when

- User wants to just commit (use git directly)
- User wants only review without shipping (use Matt `code-review` with a fixed merge-base and the originating spec/tickets; see [skill routing](../../docs/agents/skill-routing.md))
- Branch isn't ready (tests broken or accepted requirements incomplete)
- Current branch is `main`.

## Stop conditions

- `origin/main` cannot be verified → stop; never select another base branch.
- `origin` fetch and push URLs resolve to different projects, or the host/project identity cannot be resolved → stop before PR/MR operations.
- Current branch is `main` → abort.
- Merge conflicts that can't be auto-resolved → stop, show conflicts
- In-branch test failures → stop (pre-existing failures are triaged, not blocked)
- MINOR or MAJOR version bump → ask (see step 10)
- Accepted requirements still incomplete → repair in scope and recheck; stop release if they remain incomplete (see step 7).
- Review surfaces important in-scope issues → repair and recheck the exact revision; stop if an issue requires material scope or authority changes.
- The target branch is protected, its protection status cannot be verified, required human review/checks remain, the final head SHA has not been reviewed, direct merge is unavailable, or a merge queue/train is required → leave the PR/MR open and report the URL plus the exact remaining gate.

## Re-run idempotency

At step 0, use step 15's safe request lookup for the current source repository. If a merged request targets `main` and its source SHA equals current `HEAD`, check the worktree: when clean, report its URL and merge SHA and finish before step 1; when dirty, report the pending paths and stop without replaying or discarding them. This completed-run fast path prevents step 3 from replaying changes already squash- or rebase-merged into `main`. If an open request exists for the same source SHA, report both URLs and stop without mutating either request. If the matching source SHA was merged into another branch, stop and report the actual target. If no exact merged request exists, continue the full checklist; step 1 includes the user's in-scope uncommitted changes.

Every other explicit invocation runs the whole checklist, including every verification step. Only *actions* are idempotent:
- Version already bumped → skip the bump, still read the version
- Already pushed → skip the push command
- Open PR/MR already exists → retarget it to `main` if needed, then update its title and body instead of creating another.
- The current source SHA is already merged into `main` but also has an open PR/MR → stop and report both URLs; do not create or merge a duplicate.
- PR/MR is merged into `main` and its source SHA equals the current branch `HEAD` → report its URL, merge result, and merge SHA without attempting another merge.
- PR/MR is merged into another branch and its source SHA equals the current branch `HEAD` → stop and report its URL and actual target.
- A merged request with a different source SHA represents older work; create a new request for the current branch head rather than trying to retarget the merged request.
- A request closed without merging → stop and report its URL and state.
- User expressly requested PR-only → create or update the request, then stop before merging.

Never skip a verification step in a run that is not the exact completed-run fast path above.

## Workflow (16 steps)

| # | Step | File |
|---|------|------|
| 0 | Detect platform + base branch | [workflow/00-detect-platform.md](workflow/00-detect-platform.md) |
| 1 | Pre-flight (branch, status, diff) | [workflow/01-preflight.md](workflow/01-preflight.md) |
| 2 | Distribution pipeline check | [workflow/02-distribution-check.md](workflow/02-distribution-check.md) |
| 3 | Merge base branch BEFORE tests | [workflow/03-merge-base.md](workflow/03-merge-base.md) |
| 4 | Test framework bootstrap (if missing) | [workflow/04-test-bootstrap.md](workflow/04-test-bootstrap.md) |
| 5 | Run tests + triage failures | [workflow/05-run-tests.md](workflow/05-run-tests.md) |
| 6 | Coverage audit + regression check | [workflow/06-coverage-audit.md](workflow/06-coverage-audit.md) |
| 7 | Spec/ticket completion audit | [workflow/07-plan-completion.md](workflow/07-plan-completion.md) |
| 8 | Pre-landing Standards + Spec review | [workflow/08-pre-landing-review.md](workflow/08-pre-landing-review.md) |
| 9 | Adversarial review | [workflow/09-adversarial-review.md](workflow/09-adversarial-review.md) |
| 10 | Version bump (semver vX.Y.Z) | [workflow/10-version-bump.md](workflow/10-version-bump.md) |
| 11 | CHANGELOG (auto-generate) | [workflow/11-changelog.md](workflow/11-changelog.md) |
| 12 | TODOS.md update | [workflow/12-todos.md](workflow/12-todos.md) |
| 13 | Commit (bisectable chunks) | [workflow/13-commit.md](workflow/13-commit.md) |
| 14 | Push | [workflow/14-push.md](workflow/14-push.md) |
| 15 | Create/update PR/MR and merge to main when eligible | [workflow/15-create-pr.md](workflow/15-create-pr.md) |

## Reference docs

- [references/pr-body-template.md](references/pr-body-template.md) — invoke installed Matt `pr` for the PR body
- [references/test-framework-detection.md](references/test-framework-detection.md) — detect Jest/pytest/Go/etc.
- [references/regression-rule.md](references/regression-rule.md) — mandatory regression test rule
- [references/version-bump-rules.md](references/version-bump-rules.md) — semver picking rules
- [references/failure-triage.md](references/failure-triage.md) — in-branch vs pre-existing failures

## Execution rules

1. **Read each workflow file when you reach that step.** Don't load all at once — progressive disclosure.
2. **Never skip a step.** Even if it feels redundant, run it. The whole point of `/ship` is verification.
3. **Use parallel tool calls** when steps allow (e.g. step 1 runs `git status`, `git diff --stat`, `git log` in one message).
4. A human `$ship` invocation or explicit selection from `/skills` authorizes the workflow's feature-branch push and an eligible immediate PR/MR merge into an unprotected `main`. Never push commits directly to `main` or bypass branch protections.
5. **AskUserQuestion is the only allowed interactive prompt.** Use it only for unresolved material decisions and the listed release gates; accepted scope and in-scope repairs need no repeated approval.
6. At the end, output the PR/MR URL and either the merge result and merge SHA, or the exact remaining gate. For an explicit PR-only request, output the URL after create/update.

Begin with [workflow/00-detect-platform.md](workflow/00-detect-platform.md).
