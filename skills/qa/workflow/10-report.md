# Phase 10: Report

Final structured report for the user.

## Report shape

```markdown
# /qa Report — <YYYY-MM-DD HH:MM>

**URL tested**: <url>
**Tier**: Quick / Standard / Exhaustive
**Duration**: <minutes> min
**Routes visited**: <N>
**Bugs found**: <N total>
**Bugs fixed**: <N>
**Bugs deferred**: <N>

## Health score

| | Before | After | Δ |
|--|--------|-------|---|
| Console | X/10 | Y/10 | +Z |
| Functional | X/10 | Y/10 | +Z |
| Visual | X/10 | Y/10 | +Z |
| UX | X/10 | Y/10 | +Z |
| Content | X/10 | Y/10 | +Z |
| Performance | X/10 | Y/10 | +Z |
| Accessibility | X/10 | Y/10 | +Z |
| **Composite** | **X/10** | **Y/10** | **+Z** |

## Bugs fixed

### Bug #1: <title>
- Severity: P0
- URL: <url>
- Root cause: <one line>
- Fix: commit <sha> — `<commit subject>`
- Regression test: <file:line>
- Verified: re-ran repro, console clean

### Bug #2: ...

## Bugs deferred / not fixed

### Bug #N: <title>
- Severity: P2
- Reason: <explicit reason — too complex, requires design decision, env-specific>
- Followup: <suggested action — file an issue, run /investigate, etc.>

## Cosmetic / out-of-tier (not fixed by this run)

(Quick tier skips P2+P3; Standard skips P3. List them here so the user knows they exist.)

- <bug title> (P3)
- <bug title> (P3)

## Ship-readiness verdict

- **READY** — all P0/P1 fixed, regression tests passing, health score improved or held
- **NOT READY** — P0/P1 remain unfixed (list them)
- **READY WITH NOTES** — P0/P1 fixed, but some P2/P3 deferred — these are listed above

## Commits made by this run

```
<sha1> fix: <title>
<sha2> test: regression for <title>
<sha3> fix: <title>
```

## Suggested next steps

- If verdict is READY: follow the repository's documented release process when release is requested
- If verdict is NOT READY: address remaining P0/P1, then re-run `/qa`
- Optional follow-ups (separate PRs):
  - <deferred bug 1>
  - <deferred bug 2>
```

## Style rules

- **Use real numbers, not approximations.** "Found 3 bugs, fixed 2" not "found a few bugs."
- **Include commit SHAs** so the user can `git show <sha>` to inspect each fix.
- **Don't editorialize.** No "great job!", no "this app needs more work." Just facts.
- **Group by status** (fixed → deferred → cosmetic), not by route.

## Output location

Print the report directly in the chat. Don't write it to a file unless the user asks — the report is for them to read now, not archive.

## End of workflow

After printing the report, the `/qa` run is complete. Don't continue, don't suggest more iterations unless the verdict is NOT READY.
