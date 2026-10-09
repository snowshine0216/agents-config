# Test Failure Triage

When tests fail in step 5, classify each failure before deciding whether to block.

## Classification

Each failing test is one of:

- **IN-BRANCH** — failing because of changes in this branch. Was passing on `<base>`.
- **PRE-EXISTING** — failing on `<base>` too. Unrelated to this branch.
- **FLAKY** — passes some runs, fails others. Has no deterministic relationship to the diff.

## How to classify

### Quick check (one test)

```bash
# Note the failing test name
git stash  # set aside any uncommitted work
git checkout <base>
<test command for just the failing test>
git checkout -
git stash pop
```

- Same test fails on `<base>` → **PRE-EXISTING**
- Passes on `<base>` → **IN-BRANCH**

### Bulk check (many failures)

If 5+ tests fail, the per-test approach is too slow. Instead:

```bash
git stash
git checkout <base>
<full test command> 2>&1 | tee /tmp/base-test-output.txt
git checkout -
git stash pop
```

Compare the failure set. Tests that fail in both runs = PRE-EXISTING. Tests that only fail on HEAD = IN-BRANCH.

### Flaky detection

If a test passes on retry of the same code, it's FLAKY. Mark it as such; do NOT silently swallow it.

```bash
# If your test runner supports re-running just failed tests
<test command> --rerun-fails 1
```

## Handling each class

### IN-BRANCH (blocking)

These BLOCK shipping. Stop:

```
N test(s) failed due to changes in this branch:
- <test name 1> (<file:line>)
- <test name 2> (<file:line>)

Fix them, then re-run /ship.
```

Don't ship. The user must fix and re-run.

### PRE-EXISTING (non-blocking, noted)

Don't block. Add to the PR body:

```
## Test notes

K pre-existing failure(s) unchanged by this branch:
- <test name>
- <test name>

These were failing on <base> before this branch and remain unchanged. Not introduced here.
```

Optionally suggest a follow-up: "Consider running `/investigate` on these in a separate PR."

### FLAKY (non-blocking, flagged)

Add to PR body:

```
## Test notes

M flaky test(s) detected (passed on retry):
- <test name>

Recommend investigating flakiness — passing on retry hides real issues.
```

Continue shipping. Don't auto-skip the flaky test; that hides the problem.

## Edge cases

**The failure is in a test you added in this branch:**
That's IN-BRANCH. Fix it before shipping. The test is part of your change.

**The failure is in a test for code you didn't touch, but it depends on code you DID touch:**
That's IN-BRANCH. Your change broke a downstream test. Fix it.

**The failure looks like an environment issue (port already in use, missing env var):**
Not "the test's fault" — but still blocks. Either fix the test to be hermetic, or fix the environment. Don't ship around it.

**The user runs `/ship` repeatedly hitting the same pre-existing failure:**
On the 3rd run, surface it more loudly:
```
Pre-existing failure has been flagged on 3+ /ship runs. Consider running /investigate before more code lands on top of it.
```
