# Stop Conditions

When to break the loop and report to the user — and when "stopping" is actually wrong.

## Hard stops (environmental only)

STOP the loop and report when:

| Signal | Why |
|--------|-----|
| Build pipeline broken on feature branch (not just one item's PR) | Could cascade across items; pause before more land |
| Auth / credentials missing for required external service | No autonomous recovery |
| User-explicit instruction earlier in the session said "don't do X" | Honor it — user instructions override this skill |
| Approaching token/cost ceiling (declare one upfront, e.g. 500K tokens) | Pause for confirmation |

These are all **environmental** stops. Technical difficulty inside the review→fix loop is NOT a stop — see the next section.

When you stop, write a status block to PROGRESS.md and report clearly. Do NOT silently retry indefinitely on the *environmental* stops above — those need user input.

## The review→fix loop has its own exit contract

The per-item review→fix loop ([triage-fix.md](triage-fix.md)) exits **only** when ALL THREE post-ship verdicts satisfy: (1) qa or verify reports PASS, (2) the in-flow review produced inside ship reports PASS / PASS-WITH-NITS, (3) the open-PR review reports PASS / PASS-WITH-NITS (zero blockers, zero latent bugs). Canonical skills or their direct reviewer fallbacks must supply real evidence. There is no retry budget; "looks stuck after N rounds" is NOT a hard stop.

When fixes seem to cycle, the response is to sharpen the inputs (amend the plan, amend the spec, write a fuller fix prompt) and dispatch again — not to exit. See [triage-fix.md](triage-fix.md) → "Convergence diagnostics".

The only thing that breaks the review→fix loop early is one of the environmental stops above.

## Things that look like stopping but aren't

These are continuing-the-loop scenarios. Don't escalate:

- **Cosmetic review nit** → ship, don't stop (see [triage-fix.md](triage-fix.md))
- **Single test failure that's easily fixed** → fix, don't stop
- **Item is OUT-of-scope** → skip with documented reason in SKIPPED.md before the loop even starts, move to next item
- **Review→fix loop on round 4+** → keep going (see [triage-fix.md](triage-fix.md) for how to converge)
- **`verify` skill is not installed** → use the fallback chain in [verify.md](verify.md) (project smoke command, then direct entry-point detection). NOT a hard stop. Never write a fake PASS — write FAIL if no fallback path produces real evidence.
- **`code-review` skill is not installed** → run the direct `reviewer` fallback per [pr-review.md](pr-review.md). NOT a hard stop and never a skipped PASS.
- **`ship` is not installed** → fall through to bare `gh pr create` (last resort) per [ship.md](ship.md). NOT a hard stop. In the fallback tier, dispatch the review subagent per [review.md](review.md) so the verdict file still exists.
- **The canonical `qa` skill is unavailable but browser tooling exists** → use the bundled browser-evidence contract in [qa.md](qa.md). NOT a hard stop.
- **No real browser capability is available for a web project** → hard stop: document the blocker in PROGRESS.md and notify the user. `verify` is not a substitute for browser QA. Non-web projects use `verify` instead, which has its own fallback chain.

## Red flags in your own reasoning

| Thought | Reality |
|---------|---------|
| "I'll just fix this one thing without a sub-branch" | NO. Discipline. |
| "QA can wait until I batch a few items" | NO. Per-item QA catches drift between items. |
| "This nit is technically a bug but it's small" | If it'll fire in production, fix it. If it won't, ship. |
| "I'll skip the cross-branch validation, looks fine" | NO. That's where this run's worst bugs hide. |
| "The user said 'no stopping' so I should hide blockers" | NO. Honest environmental-blocker reporting IS continuing. |
| "Same finding keeps appearing — time to mark BLOCKED and move on" | NO. The exit contract requires zero blockers/latent bugs. Sharpen the prompt and dispatch again. |
| "We've done 5 fix rounds, surely we can give up" | NO. Round count is not a stop signal. Diagnose why and fix root cause. |

## How to report an environmental stop

In your message to the user:

- Which item stopped you
- Which environmental signal fired (exact error or missing credential)
- What you tried (only what's relevant — do not pretend a clean technical stop was environmental)
- Recommended unblock path
- Pointer to PROGRESS.md and the relevant `items/<id>-*.md`
