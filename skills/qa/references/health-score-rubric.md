# Health Score Rubric

Compute a 0–10 score per category, then a weighted composite.

## Categories

| Category | Weight |
|----------|--------|
| Console | 15% |
| Functional | 20% |
| Visual | 12% |
| UX | 12% |
| Content | 10% |
| Performance | 12% |
| Accessibility | 10% |
| Links | 9% |
| **Total** | **100%** |

## Per-category scoring (apply to each)

| Score | Meaning |
|-------|---------|
| 10 | Perfect — zero issues found in this category |
| 9 | Excellent — at most one P3 (cosmetic) issue |
| 8 | Very good — 2–3 P3 issues, no P2+ |
| 7 | Good — 1–2 P2 issues OR many P3 |
| 6 | Fair — 1 P1 OR many P2 |
| 5 | Mediocre — 2+ P1 |
| 4 | Poor — 1 P0 OR widespread P1 |
| 3 | Bad — 2+ P0 |
| 2 | Very bad — core flow broken, multiple P0 |
| 1 | Critical — site barely functions |
| 0 | Broken — site doesn't load / 100% blocking issues |

## Category specifics

### Console (15%)
- Errors: -3 each
- Warnings: -1 each
- Deprecation: -0.5 each
- Cap at 0

### Functional (20%)
- Each broken feature: -2 to -10 by severity
- Each silent failure (success-looking but actually broken): -3

### Visual (12%)
- Each layout break (overflow, overlap, off-screen): -1 to -3
- Each broken image: -1
- Each contrast / readability issue: -1

### UX (12%)
- Confusing flow with no feedback: -2 each
- Missing error messages: -1 each
- Inconsistent interaction patterns: -1 each

### Content (10%)
- Typo: -0.25 each
- Broken link: -1 each
- Wrong / outdated info: -1 to -3 each

### Performance (12%)
- LCP > 2.5s: -2
- LCP > 4s: -4
- CLS > 0.1: -2
- INP > 200ms: -1
- Bundle > 1MB: -1

### Accessibility (10%)
- Missing alt text on prominent images: -1 each
- Missing form labels: -2 each
- Keyboard trap: -3 each
- No focus indicator: -1
- Contrast < AA: -1 per offender

### Links (9%)
- Each 4xx link: -2
- Each link to a wrong page (typo, stale): -1

## Composite

```
composite = sum(category_score * weight) / 100
```

Round to one decimal place. Example: console=8, functional=6, visual=9, ux=7, content=10, perf=7, a11y=8, links=10 →
`8*0.15 + 6*0.2 + 9*0.12 + 7*0.12 + 10*0.1 + 7*0.12 + 8*0.1 + 10*0.09 = 7.7`

## Calibration

These thresholds are deliberately strict. A clean app should score 8–9, not 10. A 10 means literally zero observations across all categories, which is rare. Don't inflate.
