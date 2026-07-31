# Phase 2 · Steps 7–8 — Triage Findings & Fix Loop

Goal: decide what to fix vs. ship, apply the fixes, and re-verify — without opening a second PR — and keep iterating until the loop exit contract is satisfied.

## Three post-ship verdicts feed this loop

After ship, two verifiers run in parallel (qa ⊕ verify, then pr-review) plus the review verdict already captured inline by `ship`. That's three verdict files total per item.

Exactly one of QA / Verify exists per item, based on the `Project type:` line in MASTER-PLAN.md. The merge gate rejects items where both exist (see [phase-gate.md](phase-gate.md)).

| Verifier | Verdict file | Skill |
|---|---|---|
| QA | `items/<id>-qa.md` | Web projects only (per project-type XOR — see [qa.md](qa.md), [verify.md](verify.md)). Skill: `qa` |
| Verify | `items/<id>-verify.md` | Non-web projects only (per project-type XOR). `verify` (primary), library escape hatch |
| Review | `items/<id>-review.md` | Produced inside ship from canonical evidence or a direct `reviewer` fallback — see [review.md](review.md). |
| PR review | `items/<id>-pr-review.md` | Canonical `code-review` or a direct `reviewer` fallback against the open PR. |

Findings from all three feed this loop.

## Triage table

After both parallel verifiers (qa-or-verify + pr-review) report and the review verdict from `ship` is captured, classify every finding.

Note: exactly one of the QA or Verify rows fires per item, governed by the project-type XOR section above.

| Finding | Classification | Action |
|---------|----------------|--------|
| QA: FAIL with reproducible failure | **blocker** | Fix before merge. Re-QA. |
| Verify: FAIL — entry point crashed / acceptance criterion not observed | **blocker** | Fix before merge. Re-verify. |
| Review: blocker bug (will break now) | **blocker** | Fix before merge. |
| Review: latent bug (wrong regex masked by test data, fragile mock path, silent fallback, race condition) | **blocker** | Fix before merge. These are why review exists. |
| Review: cosmetic nit (naming, missing comment, style) | **nit** | Note in PR comment. Does NOT block merge. |
| Review: spec deviation that's actually an improvement | **nit / spec amendment** | Ship. Update `items/<id>-spec.md` if the new behavior should be the new contract. |
| PR review: high-confidence bug (≥80 confidence from code-review) | **blocker** | Fix before merge. |
| PR review: nit | **nit** | Does NOT block merge. |

**For the loop exit contract, "blocker" means: any FAIL verdict, any review blocker bug, any review latent bug, or any PR-review high-confidence bug.** Nits and spec-improvement deviations do NOT count as blockers.

**Default to fixing latent bugs.** Shipping a known-broken edge case to save 5 minutes is the wrong trade — the user trusts you to keep quality up.

## Loop exit contract (hard rule)

The review→fix loop exits **iff** the most recent round of the three post-ship verdicts ({QA or Verify} + review + pr-review) satisfy ALL THREE:

1. **QA or Verify: PASS** (one row, not two — whichever applies per project-type XOR) — QA: acceptance criteria met, build green, tests green. Verify: entry point exercised, every acceptance criterion observed with evidence (or sanctioned library escape hatch).
2. **Review: PASS or PASS-WITH-NITS** — zero blocker bugs, zero latent bugs
3. **PR review: PASS or PASS-WITH-NITS** — zero high-confidence bugs from canonical `code-review` or the direct reviewer fallback

There is **no retry budget** and **no "looks stuck, mark BLOCKED and move on" escape hatch**. Every round of findings → dispatch a fresh `worker` → push to the same branch → re-run the **failing verdict producers only** in parallel when supported → re-triage → repeat.

**Re-dispatch only the failing verdict producers** — not all three. If round K's QA was PASS and the fixes don't touch QA-relevant code, you do not need to re-run QA in round K+1. Re-run the verdict producer that was failing, plus any whose scope overlaps the fix (e.g. fix changed the impl → re-run verify; fix changed the user-facing surface → re-run pr-review). This saves dispatches while preserving the exit-contract guarantee.

Since review is owned by `ship`, a review-only failure routes through the ship phase again — reuse canonical evidence when it is freshly regenerated or re-run the direct reviewer fallback. Do not create a separate review task. See [review.md](review.md). If review surfaced blockers before the PR opened, ship records them in `items/<id>-ship-blocked.md`; the fix subagent addresses them and ship resumes.

If round K's findings list is identical to round K-1's, that means the previous fix subagent failed to address them. Re-dispatch with a sharper prompt that quotes the exact unaddressed findings and instructs the agent to address each line by line; do NOT exit the loop.

The only legitimate exits are the **environmental** stops in [stop-conditions.md](stop-conditions.md):
- Missing auth/credentials for required external service
- Build pipeline broken at the feature-branch level (not just this item)
- Token-budget ceiling declared upfront
- Explicit user instruction earlier in the session that takes precedence

Technical "stuck" does NOT count. Keep iterating with fresh context.

## Applying fixes

Two paths:

1. **Inline (orchestrator)** — only if all fixes are ≤ 1 file, mechanical, and address only nits or one single-line latent bug. Use sparingly.
2. **Subagent dispatch (required for any non-trivial fix)** — dispatch a fresh **`worker`**. See [subagent-prompts.md](subagent-prompts.md) → "Fix". Use `subagent-driven-development` when installed; otherwise use the bundled implementation/fix contract.

The fix subagent prompt MUST include the full structured list of findings from the prior verdict files: exactly one of `items/<id>-qa.md` or `items/<id>-verify.md`, plus `items/<id>-review.md`, plus `items/<id>-pr-review.md` — file:line, classification, and what to change. Re-pasting the findings is what makes the loop converge instead of cycling.

After fixes:

- Push to the **same sub-branch** — do NOT open a new PR
- Re-run the **failing** verdict producer(s) in parallel against the updated branch (full re-run only if the fix touched many files; targeted re-run only if the change was narrow and the prior PASS evidence still covers everything else). Re-running review means re-invoking `ship` (or addressing the specific blocker findings in the prior ship halt). The other two (qa/verify, pr-review) are dispatched normally.
- Re-triage the new reports against this same table
- If any blocker remains in any of the three verdict files, dispatch another fix round
- If all three verdict files satisfy the loop exit contract above, exit the loop and proceed to [merge.md](merge.md)

## Convergence diagnostics

If after 3+ fix rounds the same finding keeps reappearing, that is a signal — but **not a signal to give up**. It usually means one of:

- The plan is wrong (impl is faithfully following a flawed plan). Fix: amend `items/<id>-plan.md` to reflect the correct approach, then dispatch a fix subagent that reads the updated plan.
- The spec has an ambiguity the impl keeps mis-resolving. Fix: amend `items/<id>-spec.md` to nail down the acceptance criterion, then re-dispatch.
- A latent bug has a deeper architectural cause than the fix prompt described. Fix: re-read the review finding, write a fuller prompt that explains the root cause, and re-dispatch.

In every case, the action is to sharpen the inputs (plan/spec/findings) and dispatch again — not to exit the loop.

## Output

Once all three post-ship verdict files satisfy the loop exit contract (PASS / PASS-WITH-NITS, zero blockers, zero latent bugs, zero high-confidence PR-review bugs):

- Update PROGRESS.md fix column to ✅
- Note in PROGRESS.md how many fix rounds it took (useful signal for the user on item complexity)
- Proceed to [merge.md](merge.md)
