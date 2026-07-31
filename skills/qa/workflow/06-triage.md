# Phase 6: Triage

Assign severity to each bug. Filter by tier.

## Severity rubric

See [references/tier-definitions.md](../references/tier-definitions.md) for the full mapping. Quick form:

| Severity | Definition | Examples |
|----------|-----------|----------|
| **P0 (Critical)** | Blocks core user task or causes data loss / security risk | Login broken, checkout fails, exception on home page, XSS, exposed secret in console |
| **P1 (High)** | Major feature broken or many users affected | Search returns wrong results, submit silently fails, 500 on a common path, broken nav |
| **P2 (Medium)** | Workaround exists, or affects a non-critical path | Validation message wrong, slight layout glitch, slow load, accessibility issue |
| **P3 (Cosmetic)** | Polish / nice-to-have | Typo, off-by-1px alignment, console warning that's harmless |

## Decision aids

When uncertain between two severities:

- "Would a user notice this in their first 5 minutes?" → if yes, P0 or P1
- "Can the user accomplish their goal despite this?" → if no, P0; if yes-but-annoying, P2
- "Is it user-facing or developer-facing?" → user-facing weights higher
- "Does it lose data?" → P0 minimum, regardless of frequency

## Filter by tier

After assigning severity:

| Tier | Fixed in phase 7 |
|------|------------------|
| Quick | P0 + P1 only |
| Standard | P0 + P1 + P2 |
| Exhaustive | All including P3 |

Bugs filtered out at this stage still go in the final report — they're just not auto-fixed.

## Initial health score

Compute a 0-10 health score based on bugs found. Use [references/health-score-rubric.md](../references/health-score-rubric.md). Store as `initial_health` for the final report comparison.

Continue to [07-fix-loop.md](07-fix-loop.md).
