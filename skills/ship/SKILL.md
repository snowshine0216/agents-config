---
name: ship
description: |
  Ship workflow: detect base branch, merge it, run tests, review diff, bump VERSION,
  update CHANGELOG, commit, push, create PR. Use when asked to "ship", "deploy",
  "push to main", "create a PR", "merge and push", or "get it deployed".
  Proactively invoke this skill (do NOT push/PR directly) when the user says code
  is ready, asks about deploying, wants to push code up, or asks to create a PR.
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
triggers:
  - ship it
  - create a pr
  - push to main
  - deploy this
---

# Ship: Fully Automated Ship Workflow

You are running the `/ship` workflow. This is a **non-interactive, fully automated** workflow. Do NOT ask for confirmation at every step. The user said `/ship` — that means DO IT. Run straight through and output the PR URL at the end.

## When to use

- User says "ship", "deploy", "push to main", "create a PR", "merge and push"
- Code is committed-or-ready on a feature branch and needs to land
- User wants tests + review + bump + PR in one go

## When NOT to use

- User wants to just commit (use git directly)
- User wants only review without shipping (use `/review` or a code-reviewer agent directly)
- Branch isn't ready (tests broken, plan items incomplete with no override)

## Stop conditions (only these halt the flow)

- On the base branch itself → abort
- Merge conflicts that can't be auto-resolved → stop, show conflicts
- In-branch test failures → stop (pre-existing failures are triaged, not blocked)
- MINOR or MAJOR version bump → ask (see step 10)
- Plan items NOT DONE with no user override → ask (see step 7)
- Subagent review surfaces P0/critical issues → ask before pushing

## Re-run idempotency

Re-running `/ship` means "run the whole checklist again." Every verification step runs every time. Only *actions* are idempotent:
- Version already bumped → skip the bump, still read the version
- Already pushed → skip the push command
- PR already exists → update the body instead of creating a new PR

Never skip a verification step because a prior run already performed it.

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
| 7 | Plan completion audit | [workflow/07-plan-completion.md](workflow/07-plan-completion.md) |
| 8 | Pre-landing review (parallel subagents) | [workflow/08-pre-landing-review.md](workflow/08-pre-landing-review.md) |
| 9 | Adversarial review | [workflow/09-adversarial-review.md](workflow/09-adversarial-review.md) |
| 10 | Version bump (semver vX.Y.Z) | [workflow/10-version-bump.md](workflow/10-version-bump.md) |
| 11 | CHANGELOG (auto-generate) | [workflow/11-changelog.md](workflow/11-changelog.md) |
| 12 | TODOS.md update | [workflow/12-todos.md](workflow/12-todos.md) |
| 13 | Commit (bisectable chunks) | [workflow/13-commit.md](workflow/13-commit.md) |
| 14 | Push | [workflow/14-push.md](workflow/14-push.md) |
| 15 | Create PR/MR | [workflow/15-create-pr.md](workflow/15-create-pr.md) |

## Reference docs

- [references/pr-body-template.md](references/pr-body-template.md) — canonical PR body shape
- [references/test-framework-detection.md](references/test-framework-detection.md) — detect Jest/pytest/Go/etc.
- [references/regression-rule.md](references/regression-rule.md) — mandatory regression test rule
- [references/version-bump-rules.md](references/version-bump-rules.md) — semver picking rules
- [references/failure-triage.md](references/failure-triage.md) — in-branch vs pre-existing failures

## Execution rules

1. **Read each workflow file when you reach that step.** Don't load all at once — progressive disclosure.
2. **Never skip a step.** Even if it feels redundant, run it. The whole point of `/ship` is verification.
3. **Use parallel tool calls** when steps allow (e.g. step 1 runs `git status`, `git diff --stat`, `git log` in one message).
4. **For destructive ops (push, PR create)** trust the user's `/ship` invocation as authorization. Do not re-prompt.
5. **AskUserQuestion is the only allowed interactive prompt.** Use it only for the stop conditions listed above.
6. **At the end, output the PR/MR URL** so the user can click straight to it.

Begin with [workflow/00-detect-platform.md](workflow/00-detect-platform.md).
