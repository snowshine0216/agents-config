# Phase 8: Regression test (mandatory)

Every fix from phase 7 gets a regression test. No exceptions.

## What counts as a regression test

The test must:

1. **Import from real source.** Test the actual fixed code, not a mock.
2. **Fail on pre-fix code.** Verifiable: stash the fix, run the test, see it fail. Pop the stash.
3. **Pass on post-fix code.** Trivially verifiable: run the test now.
4. **Test behavior, not implementation.** Assert on observable outcomes (return value, DOM state, network call, error thrown), not internal helpers.

## Where to put the test

Match the project's test layout:

- Unit test for the bug → next to the source file (`foo.test.ts` next to `foo.ts`, or `tests/foo_test.py` next to `foo.py`)
- Integration test → in the project's integration test dir
- E2E browser test → in the project's e2e dir if it exists (Playwright, Cypress, Selenium)

Don't invent a new test directory just for QA-found bugs. Follow the project convention.

## Test framework

The project may already have a browser-test framework set up (Playwright is most common). Use it.

If no E2E framework exists and the bug requires browser-level verification, add a unit/integration test instead — the test must catch the regression at the lowest level that's feasible.

## Verify the test

After writing the test:

```bash
# 1. Run it — should pass on current (fixed) code
<test command for this test only>

# 2. Verify it would have caught the bug
git stash
<test command>     # should FAIL
git stash pop
<test command>     # should PASS again
```

If step 2 doesn't fail on pre-fix code, the test is wrong. Rewrite it.

## Commit the test

Same commit as the fix, OR a follow-up commit:

```bash
git add <test file>
git commit -m "test: regression for <bug title>"
```

If grouping with the fix:
```bash
git commit --amend  # only if the fix commit hasn't been pushed
```

## When a regression test is impossible

Rare, but happens:
- Flaky / non-deterministic bug you haven't isolated
- Environment-specific (only fails on certain browsers / OS / hardware)
- Race condition you can't reproduce in test env

In those cases, add to the final report:
```
Bug #N: <title> — fix applied but no regression test possible. Reason: <specific reason>. Manual verification: <steps>.
```

Flag this for the user to review before shipping.

Continue to [09-final-qa.md](09-final-qa.md).
