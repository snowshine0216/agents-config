# Mandatory Regression Test Rule

Every bug fix MUST ship with a regression test. No exceptions.

## What makes a regression test valid

A regression test for bug B is valid if and only if:

1. **It would have caught B.** Run the test against the pre-fix code → it must FAIL.
2. **It passes on the fix.** Run the test against the post-fix code → it must PASS.
3. **It imports from real source.** The thing under test is the actual fixed code, not a mock of it.
4. **It tests behavior, not implementation.** Asserts on observable outcomes (return value, side effect, error), not internal calls.

Failure of any of (1)-(4) means the test is not a regression test for B. It's a test, but it doesn't prove the bug is fixed.

## How to verify (1) before claiming the fix is done

Use the same recorded temporary baseline worktree as test-failure triage. Capture a fresh
repository-state digest and require `guard --boundary switch` immediately before the verified
runner adds and removes the temporary baseline worktree at the resolved `INTEGRATION_TARGET`.
Record pre/post worktree inventories on success and failure. Run the new test against the baseline
there and require failure, then run it in the unchanged primary checkout and require a pass. Never
stash, checkout, or switch the primary checkout for regression verification.

If the test passes on pre-fix code, the test is testing the wrong thing. Rewrite it.

## When you can't write a regression test

You can't write one if:
- You don't understand the bug well enough to specify the failing input
- The bug is in flaky / non-deterministic code and you haven't isolated the determinism boundary
- The bug is in environment-specific code (race condition, hardware-dependent timing)

In those cases, the fix is NOT done. Either:
1. Investigate further until you understand the bug deterministically
2. Refactor to make the bug deterministic and testable, then fix it
3. Document explicitly in the PR body: "Cannot regression-test because <specific reason>. Manual verification: <steps>."

Option 3 requires user override during step 6 of `/ship`.

## Edge case: pure refactors

A pure refactor (no behavior change) doesn't have a "bug" to regress. But the existing tests should cover the affected behavior. If they don't, the refactor is risky — add coverage before refactoring.

## Edge case: bugs in tests themselves

If the bug was a wrong assertion in a test, the regression test is the fixed assertion plus a comment explaining the original wrong behavior. The pre-fix test would have passed wrongly; the new assertion catches it.
