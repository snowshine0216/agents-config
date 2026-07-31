# Phase 9: Final QA

After all bugs are fixed, re-run a full pass to verify:
1. The fixes actually held
2. The fixes didn't introduce new bugs
3. The unit / integration tests still pass

## Re-run all repros

For each bug that's marked FIXED, re-execute the original repro steps from phase 5. Verify:
- Original bug doesn't reproduce
- No new console errors on the affected page
- No new network failures

If a previously fixed bug now reproduces → the fix regressed. Bisect via `git log` since the fix commit to find what undid it.

## Smoke-test adjacent pages

For each route that had a bug, also visit:
- The previous route in nav order
- The next route in nav order
- The home page

This catches regressions where a "fix" changed shared code (a util, a component, a CSS rule) and broke something else.

## Run the test suite

```bash
# Use the project's test command from references/test-framework-detection (in ship)
npm test  # or pytest / go test / cargo test / etc.
```

All tests should pass. Including the regression tests just added.

If any test fails:
- If it's one of the regression tests added in phase 8 → the fix isn't actually correct. Iterate back to phase 7.
- If it's a pre-existing test broken by a fix → the fix has unintended scope. Iterate or roll back.

## Compute final health score

Same rubric as phase 6. See [references/health-score-rubric.md](../references/health-score-rubric.md). Store as `final_health`.

Compare `initial_health` vs `final_health`:
- Improvement expected
- Same score = either no bugs were P0/P1 weight, or the rubric needs adjustment
- Lower score = something regressed; investigate before reporting

## Edge case: no bugs found in initial pass

Skip phases 7 and 8 entirely. Set `final_health == initial_health`. Move to phase 10 to write the all-clean report.

Continue to [10-report.md](10-report.md).
