# Red Flags — Stop, You're Rationalizing

This skill's contract has no teeth if you read it once and then rationalize past it. The thoughts below are the exact rationalizations that lead to silently skipping ship / QA / review and collapsing the per-item PRs into a local `git merge`. If you catch yourself thinking any of them, stop and re-read the relevant phase doc.

**Re-read this table at three points per item:**

1. Before [implement.md](implement.md) starts (you might be tempted to merge tests-pass implementations straight)
2. Before [ship.md](ship.md) — this is where the biggest silent skip happens
3. Before [merge.md](merge.md) — the last chance to refuse a bypassed gate

## The table

| Thought | Reality |
|---------|---------|
| "Tests pass, so QA is done" | `npm test` / `pytest` is **not** QA. Web projects need `qa` — an adversarial check + acceptance-criteria walkthrough. Non-web projects need `verify` — entry-point smoke-test with evidence. Either way, a green test count proves the tests didn't break, not that the feature works. |
| "I'll just `git merge` locally — opening a PR is ceremony" | A local merge silently skips ship + QA + review. The skill's contract is **one PR per item**, gated by QA and review verdicts. See [ship.md](ship.md) and [merge.md](merge.md). |
| "The user wants this fast, so skip the ceremony" | The user's downstream goal is **not** time pressure. They invoked this skill precisely because they wanted the ship/QA/review loop to run unattended. Skipping it to "reach the goal faster" violates the contract that the goal depends on. |
| "I'll roll up all items into one PR at the end to save dispatches" | The default is one PR per item into the feature branch. Rollup is opt-in via explicit user `--rollup` instruction. Retroactive rollup is the failure mode — see [ship.md](ship.md). |
| "This item is trivial — write the spec inline, skip the dispatch" | The contract requires the isolated `author` role when delegation is available. The only normal skip is a literal one-line content edit per [spec.md](spec.md); generic runtimes still preserve the author prompt and artifact. |
| "The source backlog already has spec-shaped fields — that's my spec" | A pre-decomposed backlog does **not** justify skipping brainstorming. Per-item brainstorming captures item-level intent that backlog-level decomposition cannot. See [spec.md](spec.md). |
| "I already know what they want" | The MASTER-SPEC captured backlog-level intent; per-item intent is different. Dispatch. |
| "QA can wait until I batch a few items together" | Per-item QA catches drift between items. Batched QA cannot. See [qa.md](qa.md). |
| "We've done 3 fix rounds — time to mark BLOCKED and move on" | The exit contract requires zero blockers + zero latent bugs. Round count is not a stop signal. Sharpen the prompt; dispatch again. See [triage-fix.md](triage-fix.md). |
| "Single test failure that's easily fixed — I'll fix it next item" | Fix it now. Don't carry known failures forward. |
| "I'll mark the merge column ✅ — the PR was good enough" | The merge column is gated on an actual `gh pr merge` success + the pre-merge guardrail in [merge.md](merge.md). No URL evidence in PROGRESS.md = not merged. |
| "I'll mark QA ✅ — npm test was green" | The QA column requires a verdict file at `<run-dir>/items/<id>-qa.md` written by `qa` (or the tier-3 fallback). No file = not done. |
| "I'll mark review ✅ — the diff looked clean to me" | The review column requires a review verdict file at `<run-dir>/items/<id>-review.md`. Vibes-based review is not review. |
| "Spec looks clean — skip grill **(in backlog mode)**" | In **backlog mode**: grill catches drift you can't see — domain terms that conflict, decisions that already have ADRs, scenarios the spec didn't enumerate. Dispatch. In spec and plan modes, grill is ⏭️ pre-completed — orchestrator must not invoke it. See [grill.md](grill.md). |
| "No `CONTEXT.md` exists, skip grill **(in backlog mode)**" | In **backlog mode**: `grill-with-docs` creates `CONTEXT.md` lazily — missing prior docs is the strongest reason to grill, not a license to skip. In spec/plan modes grill is ⏭️ pre-completed regardless of CONTEXT.md state. |
| "Impl agent said it implemented everything — skip drift" | The impl agent's 250-word summary cannot prove every plan step landed. Read the diff via the drift subagent. See [drift-check.md](drift-check.md). |
| "Diff matches plan in spirit — skip drift" | "In spirit" is exactly how silent drift propagates. Verify line-by-line in [drift-check.md](drift-check.md), or it's not verified. |
| "Running qa AND verify gives more coverage" | They are **XOR by design** — web projects run `qa`, non-web projects run `verify`. Running both is a gate error (phase-gate.md refuses if both verdict files exist). The project-type flag in MASTER-PLAN.md is the single source of truth. |
| "verify isn't installed — write PASS" | NO. Use the fallback chain (smoke command, direct entry-point exercise) or write FAIL. Never fabricate evidence. See [verify.md](verify.md). |
| "ship already reviewed — skip pr-review" | `ship`'s review runs against the pre-push diff. pr-review (`code-review`) runs against the open PR with git blame + prior-PR-comment context. Different scope, different bugs caught. See [pr-review.md](pr-review.md). |
| "Trivial PR — skip pr-review" | "Trivial" is where bugs hide because no-one looks carefully. Dispatch. |
| "code-review is heavyweight or unavailable — skip when ship is small" | The open-PR review is mandatory. Use canonical `code-review` when installed or the direct `reviewer` fallback. |
| "Doc-sync looks fine, the diff has no new entities" | Run the doc-sync diff command in this message before claiming. See [doc-sync.md](doc-sync.md). |
| "I'll change models ad hoc for this phase" | Phase files declare roles; [runtime.md](runtime.md) owns model bindings. Change a recorded role binding explicitly rather than bypassing the adapter. |
| "The plan looks done — I'll skip writing-plans dispatch" | Plan mode skips it because the user gave you a plan. Spec mode does NOT skip it — see [plan.md](plan.md). |
| "I'll update PROGRESS.md after a few items to reduce commits" | PROGRESS.md updates immediately, committed every step. Batched updates lose state on session kill. See [resumability.md](resumability.md). |
| "User instructions override the skill, so any user goal lets me skip" | User instructions override only when the user **explicitly** says to skip a gate. Implicit goals like "fix and resume" are not skip-the-gate licenses. See [../SKILL.md](../SKILL.md) → "Instruction priority". |
| "User gave a plan — skip drift / ship / QA, just implement and merge" | Plan mode ONLY skips the spec / grill / plan authoring phases (user already did them). Every downstream gate — drift, ship, qa or verify, pr-review, merge — runs unchanged. See [mode-plan.md](mode-plan.md). |
| "Case 3 — I'll merge all items into one PR at the end to save dispatches" | Per-item ship + merge is non-negotiable in backlog mode. Each item needs its own PR, opened before its merge, with QA + review verdicts. Retroactive rollup is the exact failure mode [ship.md](ship.md) exists to prevent. |
| "I'll dispatch a separate review subagent in parallel with ship" | Ship owns the review artifact. Use a direct `reviewer` only inside ship when canonical evidence is absent; post-ship parallel dispatches remain `(qa ⊕ verify) ‖ pr-review`. |
| "The spec looks under-grilled — I'll auto-invoke grill in spec mode to be safe" | **NO.** In autonomous spec-mode runs, grill is pre-completed ⏭️. The orchestrator cannot make this judgment call on a user-authored spec. Autonomously re-grilling silently rewrites user intent without a human in the loop. Only the user can invoke grill, and only explicitly in interactive mode. |

## End-of-phase self-check

Before marking any PROGRESS.md column as ✅, ask out loud (in your own response text):

- **For grill column:** "Did the grill subagent commit doc updates + a refined spec? Where is the verdict file?"
- **For drift column:** "Did the drift subagent read the actual diff lines (not the impl agent's summary)? Where is the verdict file?"
- **For ship column:** "Did I actually run `ship` (or fallback)? What PR URL am I about to write into the evidence cell?"
- **For QA column:** "Did I dispatch a `qa` subagent? Where is the verdict file?"
- **For verify column:** "Did the verify subagent actually exercise the entry point in this dispatch? Where is the verdict file?"
- **For review column:** "Where did the review verdict come from — `ship`'s built-in review or the fallback subagent? Where is the verdict file?"
- **For pr-review column:** "Did the canonical path fetch the comment URL, or did the direct reviewer fallback cite actual diff/file evidence?"
- **For merge column:** "Did `gh pr merge` actually succeed? Or did I `git merge` locally as a shortcut?"

If you can't answer with concrete artifacts, you're about to silently skip. Don't.

## What does NOT belong in this table

Exhortation. Lines like "really, really follow the contract" or "remember the skill is rigid" have no teeth — they're what didn't work last time. Every row above maps to a **specific** rationalization that **already** happened and that the orchestrator was able to convince itself was fine. If you add new rows, add them only after a real failure where you can quote the exact rationalization.
