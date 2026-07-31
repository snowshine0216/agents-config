# Phase 7: Fix Loop

For each in-tier bug, run the loop: locate → fix → commit → re-test → classify.

Process bugs in severity order: P0 first, then P1, then P2 (if Standard tier), then P3 (if Exhaustive).

## 7a. Locate the source

For each bug:

1. Read the bug's URL + repro + console excerpt.
2. Grep the codebase for relevant signals:
   - Error message text from console
   - File:line from stack trace
   - Component / route name from URL
3. Read the relevant source file(s).
4. Form a hypothesis: "The bug is in `<file>:<line>` because `<reason>`."

If you can't locate the source in 3-4 grep+read iterations, the bug may need `/investigate`-style root-cause work. Stop and tell the user — don't guess-fix.

## 7b. Fix

Apply the fix. Match the project's existing style. If unsure about an approach, prefer the most conservative one.

**Anti-patterns to avoid:**
- Adding broad try/catch that swallows the error
- Returning a default value to hide a missing dependency
- Wrapping the call site instead of fixing the root cause
- Adding a feature flag to skip the broken path

If the bug requires a non-trivial design choice, **STOP** and ask the user. Don't make architectural decisions inside a QA fix loop.

## 7c. Commit atomically

One bug per commit. Style:

```bash
git add <changed files>
git commit -m "fix: <bug title shortened to imperative>"
```

Example: `fix: accept apostrophes in login email validation`

If multiple files need to change together for one bug, that's still one commit (they're part of the same fix).

## 7d. Re-test in the browser

This is non-negotiable. After every fix:

1. Reload the affected page in the same tab:
   ```
   mcp__claude-in-chrome__navigate({tabId: <id>, url: "<bug URL>"})
   ```
2. Re-run the exact repro steps from the bug report.
3. Verify:
   - The expected behavior now occurs
   - The console is clean (or at least the original error is gone)
   - The network requests succeed

If the bug is now fixed → mark `bugs[N].status = "fixed"`, record commit SHA.
If the bug is still there → the fix didn't land. Iterate (back to 7a).
If a NEW bug appeared → log it as a new entry. Don't ignore.

## 7e. Classify outcome

Each bug, after the loop:

- **FIXED** — verified in browser, committed
- **PARTIALLY FIXED** — the original repro is gone but a related issue remains
- **CANNOT REPRODUCE** — the bug doesn't manifest now (flaky? env-specific?) — note this and move on
- **DEFERRED** — too complex, requires architectural work; logged in TODOS for follow-up
- **WONT FIX** — the user decided not to fix (rare; usually means the bug report was wrong)

## 7f. Self-regulation (STOP AND EVALUATE)

After each fix, check:

- Has this loop run >5 times on bugs that keep recurring? → STOP. The codebase has a structural problem that QA-loop fixes can't solve. Tell the user.
- Has the same fix been applied and reverted? → STOP. You're going in circles.
- Are new bugs appearing faster than old ones get fixed? → STOP. There's a regression cascade.
- Are you about to make a 500+ line change for a "small bug"? → STOP. Either the bug isn't small or you're over-engineering. Ask the user.

The stop condition is good for everyone. Don't push through it.

## 7g. Regression test (mandatory)

Before considering the bug truly fixed, add a regression test. See [08-regression-test.md](08-regression-test.md).

If you can't write a regression test, the fix is suspect — flag it in the final report.

Continue to [08-regression-test.md](08-regression-test.md).
