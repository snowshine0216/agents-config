# Tier Definitions

`/qa` runs in one of three tiers. Tier determines which bug severities get auto-fixed in phase 7.

## Quick

**Scope**: P0 (Critical) + P1 (High) only
**Use when**: Smoke test, post-deploy canary check, time-constrained verification
**Time budget**: ~10–15 min

Phase 7 fixes P0 and P1 only. P2/P3 go into the report under "Out-of-tier".

## Standard (default)

**Scope**: P0 + P1 + P2 (Medium)
**Use when**: Pre-PR verification, before merging a feature
**Time budget**: ~30–45 min

Phase 7 fixes P0, P1, and P2. P3 goes into the report under "Out-of-tier".

## Exhaustive

**Scope**: All severities including P3 (Cosmetic)
**Use when**: Pre-release polish, major version bump, public launch
**Time budget**: ~60–90 min

Phase 7 fixes everything found.

## Severity definitions (the source of truth)

### P0 — Critical

Blocks a core user task or causes data loss / security risk.

Examples:
- Login broken (no one can sign in)
- Checkout fails silently (revenue lost)
- Exception on the home page
- XSS / SQL injection / auth bypass
- Sensitive data exposed in console / network response
- Data loss on submit (form data discarded without warning)
- Cannot recover from an error state (must reload tab)

### P1 — High

Major feature broken or many users affected.

Examples:
- Search returns wrong results
- Submit silently fails (user thinks it worked but didn't)
- 500 on a common path (but recoverable)
- Broken main navigation
- Hydration mismatch causing UI flicker
- Race condition that fires on most loads
- Mobile menu doesn't open

### P2 — Medium

Workaround exists, or affects a non-critical path.

Examples:
- Validation message is wrong but the user can still figure it out
- Slight layout glitch on an uncommon viewport
- Slow page load (3-5s LCP)
- Missing accessibility label on a non-critical control
- Console warning (not error)
- Date format inconsistent across pages
- Hover state missing

### P3 — Cosmetic

Polish, nice-to-have, doesn't affect functionality.

Examples:
- Typo in a heading
- Off-by-1px alignment
- Slightly inconsistent button radius
- Console deprecation notice
- Suboptimal but functional copy ("Click here" instead of action verb)
- Animation a tad too fast

## Severity decision aids

Stuck between two severities? Use these tiebreakers:

| Question | Implication |
|----------|-------------|
| "Would a user notice this in their first 5 minutes?" | Yes → P0/P1 |
| "Can the user accomplish their goal despite this?" | No → P0 |
| "Is it user-facing or developer-facing?" | User-facing weights higher |
| "Does it lose data?" | P0 minimum regardless of frequency |
| "Is there a workaround the user would discover?" | Yes → at most P2 |
| "Does it happen on the most-trafficked page?" | Bump up one tier |

## Severity vs frequency

These rubrics are about severity (impact when it hits), not frequency (how often it hits). For frequency multipliers:

- Bug hits 100% of users → use raw severity
- Bug hits ~10% of users → consider dropping one tier (P0 → P1)
- Bug hits < 1% of users (rare edge case) → drop one or two tiers

But: a 1% data-loss bug is still P0. Severity floor for data loss and security is P0 no matter how rare.

## Tier selection ask

In phase 1, if not obvious from context, ask:

```
AskUserQuestion:
"Which tier?"
- A) Standard — P0+P1+P2 fixed (recommended for PR verification)
- B) Quick — P0+P1 only (fast smoke test)
- C) Exhaustive — all severities including cosmetic (for release polish)
```
