---
name: qa
description: Use when a web application needs comprehensive browser QA, bug discovery, test-and-fix iteration, regression verification, or pre-ship confidence.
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
- No web app exists (CLI tool, library) — run the project's documented test commands
- Unit test failures only — run the relevant tests directly; use `implement` when a code fix is requested

## Tiers

| Tier | Scope | When |
|------|-------|------|
| **Quick** | Critical + High severity only | Smoke test, time pressure, post-deploy canary |
| **Standard** | + Medium severity | Default for PR verification |
| **Exhaustive** | + Cosmetic / nice-to-have | Pre-release polish, major version bump |

Ask the user which tier if it's not obvious from context. Default to **Standard**.

See [references/tier-definitions.md](references/tier-definitions.md) for the full bug severity rubric.

## Browser driver

**REQUIRED SUB-SKILL:** Read and use `playwright` for every browser operation. Treat its Playwright CLI workflow, wrapper, snapshot refs, and artifact conventions as the single source of truth.

Do not substitute Chrome MCP, an in-app browser, or ad hoc browser automation unless the user explicitly requests a different driver. See [references/browser-tools-cheatsheet.md](references/browser-tools-cheatsheet.md) for the QA-oriented CLI command map.

## Diff-aware mode (automatic on feature branches)

If invoked on a feature branch with no URL specified, derive the test scope from `git diff <base>...HEAD --name-only`. See [references/diff-aware-mode.md](references/diff-aware-mode.md). This focuses testing on the routes/components actually changed, not the whole site.

## Workflow (10 phases)

| # | Phase | File |
|---|-------|------|
| 1 | Setup (initialize Playwright CLI, get test URL) | [workflow/01-setup.md](workflow/01-setup.md) |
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
- [references/browser-tools-cheatsheet.md](references/browser-tools-cheatsheet.md) — Playwright CLI commands for QA tasks
- [references/tier-definitions.md](references/tier-definitions.md) — severity definitions

## Execution rules

1. **Read each phase file when you reach it.** Progressive disclosure — don't load everything at once.
2. **Never skip either browser track.** Run visual checks with headed rendering and screenshots, and run interaction checks through fresh snapshot refs. Unit tests and DOM evaluation do not replace either track.
3. **Keep interactions safe.** Do not trigger destructive actions or external side effects without explicit authority; handle dialogs with the Playwright CLI commands documented by the `playwright` skill.
4. **Inspect and capture evidence.** Open captured screenshots with the runtime's local-image viewer; screenshot generation alone is not visual testing. Save screenshots or traces under `output/playwright/`, retain positive evidence for successful primary flows, and include console evidence plus reproducible steps for bugs. No "looks broken" or "looks good" without inspected proof.
5. **Fix one bug at a time, commit each fix atomically.** Easier to bisect and revert.
6. **Re-verify after every fix.** "Tested locally and it works" without re-running the actual scenario is unacceptable.
7. **Stop and ask if you're rabbit-holing.** Self-regulation rules in [workflow/07-fix-loop.md](workflow/07-fix-loop.md).

Begin with [workflow/01-setup.md](workflow/01-setup.md).
