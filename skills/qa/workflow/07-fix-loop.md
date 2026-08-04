# Phase 7: Fix Loop

Process in-tier bugs by severity: P0, P1, P2 for Standard, then P3 for Exhaustive. For each bug run locate, fix, regression-test, commit, and Playwright re-verification.

## Locate and fix

Use the URL, reproduction steps, console evidence, stack traces, and route or component names to locate the source. Form a concrete hypothesis before editing. If four focused search-and-read iterations do not locate the cause, stop and report that disciplined diagnosis is required.

Apply the smallest root-cause fix that matches repository conventions. Do not swallow errors, hide missing dependencies with defaults, wrap only the failing call site, or introduce a feature flag to skip the broken path. Stop for non-trivial architectural decisions.

## Add a regression test

Before committing, add the lowest-level automated test that would have caught the bug. Follow [08-regression-test.md](08-regression-test.md).

## Re-test with Playwright CLI

```bash
"<qa-runner-path>" open "<resolved bug URL>" --headed
"<qa-runner-path>" snapshot
```

Replay the exact ref-driven reproduction sequence, re-snapshot after state changes, and then capture diagnostics:

```bash
"<qa-runner-path>" screenshot
"<qa-runner-path>" console warning
"<qa-runner-path>" network
```

Replace `<qa-runner-path>` and `<resolved bug URL>` before running the block. Resolve a relative screenshot path under the directory printed by `"<qa-runner-path>" --qa-evidence-dir`, open and inspect the fresh image, then verify the expected behavior, removal of the original console or network failure, and absence of a new visible regression. Iterate when the original issue persists; log any new issue separately.

## Commit atomically

Commit one verified bug per commit:

```bash
git add <changed files>
git commit -m "fix: <imperative bug title>"
```

Replace `<changed files>` and `<imperative bug title>` with the verified bug's actual paths and title before running these example commands.

Record FIXED, PARTIALLY FIXED, CANNOT REPRODUCE, DEFERRED, or WONT FIX plus the evidence path and commit SHA.

## Stop conditions

Stop and reassess when the loop exceeds five recurring failures, the same fix is applied and reverted, regressions appear faster than fixes, or a nominally small bug requires a 500-line change.

Continue to [08-regression-test.md](08-regression-test.md).
