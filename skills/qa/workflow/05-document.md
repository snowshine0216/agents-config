# Phase 5: Document

Turn the raw observations from phase 4 into actionable bug reports.

## Bug report shape

For each bug found:

```
### Bug #N: <one-line title>

**Severity**: P0 / P1 / P2 / P3 (placeholder — set in phase 6 triage)
**URL**: <where it happens>
**Category**: Functional / Visual / Performance / Console / Network / Accessibility / Content / UX

**Repro steps**:
1. <action>
2. <action>
3. <action>

**Expected**: <what should happen>
**Actual**: <what happens>

**Evidence**:
- Console: <excerpt if relevant>
- Network: <request that failed if relevant>
- Screenshot: <reference if captured>

**Hypothesis** (optional): <if you can guess at the cause from the diff or framework knowledge>
```

## Quality bar for each report

- **Title** must be specific. ❌ "Login broken" → ✅ "Login form rejects valid email with apostrophe (e.g. o'connor@example.com)"
- **Repro steps** must be replayable by a stranger. Include the exact text typed, exact button clicked.
- **Expected vs actual** must be observable, not subjective. ❌ "Looks weird" → ✅ "Submit button overlaps the cancel button on viewports < 768px wide"
- **No duplicates**. Group multiple manifestations of one root cause into a single bug. (e.g. "All three forms reject apostrophes" = one bug, not three.)

## Skip these

Don't document:
- Stuff that's clearly intentional and well-designed (e.g., "Modal closes on outside click — is this a bug?" No.)
- Personal style preferences (font choice, button color shade) unless DESIGN.md / brand guidelines explicitly call them out
- Theoretical issues you didn't observe ("if 10,000 users hit this at once it might...") — that's load testing, not QA

## Categories — quick definitions

| Category | What it is |
|----------|-----------|
| Functional | Feature doesn't work or works wrong (form rejects valid input, button does nothing) |
| Visual | Layout broken, overflow, overlap, wrong color, missing image |
| Performance | Slow load, jank, long task, large CLS |
| Console | JS error, warning, deprecation notice in DevTools console |
| Network | 4xx / 5xx / timeout / CORS / wrong endpoint |
| Accessibility | Missing labels, keyboard trap, color contrast, no focus ring |
| Content | Typo, broken link, wrong text, missing image alt |
| UX | Confusing flow, missing feedback, unclear error message |

Continue to [06-triage.md](06-triage.md).
