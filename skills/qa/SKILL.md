---
name: qa
description: |
  Systematically QA test a web application and fix bugs found. Runs QA testing,
  then iteratively fixes bugs in source code, committing each fix atomically and
  re-verifying. Use when asked to "qa", "QA", "test this site", "find bugs",
  "test and fix", or "fix what's broken".
  Proactively suggest when the user says a feature is ready for testing
  or asks "does this work?". Three tiers: Quick (critical/high only),
  Standard (+ medium), Exhaustive (+ cosmetic). Produces before/after health scores,
  fix evidence, and a ship-readiness summary.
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
  - qa this
  - test the site
  - find bugs
  - test and fix
---

# QA: Systematic Test + Fix Loop

You are running `/qa`. This is a test → triage → fix → re-verify loop.

## When to use

- User says "qa", "test the site", "find bugs", "test and fix"
- A feature is ready for browser-based verification
- After a deploy, before announcing to users
- Before shipping a PR with frontend changes

## When NOT to use

- User wants only a bug report, no fixes → tell them to use `/qa-only` style report mode (or set tier = report-only here)
- No web app exists (CLI tool, library) — use `/ship`'s test step instead
- Unit test failures only — those belong to `/ship`

## Tiers

| Tier | Scope | When |
|------|-------|------|
| **Quick** | Critical + High severity only | Smoke test, time pressure, post-deploy canary |
| **Standard** | + Medium severity | Default for PR verification |
| **Exhaustive** | + Cosmetic / nice-to-have | Pre-release polish, major version bump |

Ask the user which tier if it's not obvious from context. Default to **Standard**.

See [references/tier-definitions.md](references/tier-definitions.md) for the full bug severity rubric.

## Browser tool

This skill drives the browser via Claude-in-Chrome MCP tools. They're deferred — load them on demand:

```
ToolSearch({query: "select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__read_page,mcp__claude-in-chrome__find,mcp__claude-in-chrome__form_input,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__read_console_messages,mcp__claude-in-chrome__tabs_create_mcp", max_results: 8})
```

See [references/browser-tools-cheatsheet.md](references/browser-tools-cheatsheet.md) for which tools to use when.

## Diff-aware mode (automatic on feature branches)

If invoked on a feature branch with no URL specified, derive the test scope from `git diff <base>...HEAD --name-only`. See [references/diff-aware-mode.md](references/diff-aware-mode.md). This focuses testing on the routes/components actually changed, not the whole site.

## Workflow (10 phases)

| # | Phase | File |
|---|-------|------|
| 1 | Setup (load browser tools, get test URL) | [workflow/01-setup.md](workflow/01-setup.md) |
| 2 | Authenticate (if needed) | [workflow/02-authenticate.md](workflow/02-authenticate.md) |
| 3 | Orient (sitemap, derive routes from diff) | [workflow/03-orient.md](workflow/03-orient.md) |
| 4 | Explore (navigate, interact, capture) | [workflow/04-explore.md](workflow/04-explore.md) |
| 5 | Document (bug reports with repro) | [workflow/05-document.md](workflow/05-document.md) |
| 6 | Triage (classify severity) | [workflow/06-triage.md](workflow/06-triage.md) |
| 7 | Fix loop (locate → fix → commit → re-test) | [workflow/07-fix-loop.md](workflow/07-fix-loop.md) |
| 8 | Regression test (lock in each fix) | [workflow/08-regression-test.md](workflow/08-regression-test.md) |
| 9 | Final QA (full re-run) | [workflow/09-final-qa.md](workflow/09-final-qa.md) |
| 10 | Report (before/after health score) | [workflow/10-report.md](workflow/10-report.md) |

## Reference docs

- [references/health-score-rubric.md](references/health-score-rubric.md) — 0–10 across categories
- [references/diff-aware-mode.md](references/diff-aware-mode.md) — derive routes from git diff
- [references/framework-guidance.md](references/framework-guidance.md) — Next.js / Rails / WordPress / SPA quirks
- [references/browser-tools-cheatsheet.md](references/browser-tools-cheatsheet.md) — which MCP tool for which task
- [references/tier-definitions.md](references/tier-definitions.md) — severity definitions

## Execution rules

1. **Read each phase file when you reach it.** Progressive disclosure — don't load everything at once.
2. **Never skip the browser.** When the user invokes `/qa`, they want real browser-based testing. Don't substitute unit tests or evals.
3. **Don't trigger JS alerts/confirms/prompts.** They block the browser. If you must interact with an alert-triggering element, warn the user first.
4. **Capture evidence for every bug.** Screenshot + console snippet + repro steps. No "looks broken" without proof.
5. **Fix one bug at a time, commit each fix atomically.** Easier to bisect and revert.
6. **Re-verify after every fix.** "Tested locally and it works" without re-running the actual scenario is unacceptable.
7. **Stop and ask if you're rabbit-holing.** Self-regulation rules in [workflow/07-fix-loop.md](workflow/07-fix-loop.md).

Begin with [workflow/01-setup.md](workflow/01-setup.md).
