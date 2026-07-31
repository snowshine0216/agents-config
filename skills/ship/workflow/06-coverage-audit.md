# Step 6: Coverage audit + regression check

Audit whether the diff introduces uncovered behavior.

## What to check

For each meaningful change in `git diff <base>...HEAD`:

1. **New function / class / endpoint**: has at least one test? (grep test files for the symbol name)
2. **Bug fix**: has a regression test that would have caught the bug? See [references/regression-rule.md](../references/regression-rule.md).
3. **Modified function**: do existing tests still cover the new branches? Read the test file, scan for branch coverage.
4. **New conditional / error path**: tested? Or only the happy path?

## Tooling

If the project has a coverage tool, use it:

| Stack | Command |
|-------|---------|
| Node (Vitest) | `npm test -- --coverage` |
| Node (Jest) | `npm test -- --coverage` |
| Python | `pytest --cov` (needs pytest-cov) |
| Go | `go test ./... -coverprofile=coverage.out` |
| Rust | `cargo tarpaulin` or `cargo llvm-cov` |
| Ruby (RSpec) | SimpleCov auto-runs if installed |

Read the coverage report. Focus on **changed files** only — full-repo coverage is noise.

## E2E test decision matrix

| Change | Unit test | Integration test | E2E test |
|--------|-----------|------------------|----------|
| Pure function refactor | required | nice | no |
| New API endpoint | required | required | nice |
| New UI component | required | required | nice (if user flow) |
| New user flow | required | required | **required** |
| Bug fix | required | required (if I/O) | no |
| Migration / schema change | required | **required** | no |
| Config / dependency bump | no | smoke test | no |
| Docs only | no | no | no |

If the matrix says "required" and no test exists, add one. Don't ship without it.

## Regression rule (mandatory)

Every bug fix MUST have a regression test that:
1. Imports from the actual fixed source (no mocks of the thing under test)
2. Fails on the pre-fix code (verify by stashing the fix temporarily)
3. Passes on the post-fix code

If you can't write a regression test, you don't understand the bug well enough to claim it's fixed. Stop.

## Gate

After audit, if there are coverage gaps:

```
AskUserQuestion:
"Coverage gaps detected: <list>. Generate tests now or proceed without?"
- A) Generate tests now (recommended)
- B) Proceed — accept gap, will note in PR body
- C) Stop — I'll add tests manually then re-run /ship
```

A → write tests, run them, commit as a separate commit.
B → note gap in PR body under "Coverage Notes".
C → stop the workflow.

Continue to [07-plan-completion.md](07-plan-completion.md).
