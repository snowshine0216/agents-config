# Phase 2 · Step 4 — Implement

Goal: execute the per-item plan on the sub-branch, producing code and tests that match the spec.

## REQUIRED SKILL

Use `subagent-driven-development` before dispatch when it is installed. Otherwise the bundled implementation prompt and phase gates are the required fallback.

That skill is the canonical guide for executing implementation plans with independent tasks in-session — it covers prompt construction, scope isolation, verification loops, and review checkpoints. Hand-rolling the subagent dispatch here loses those guarantees.

Invoke it via:

In Codex, explicitly mention `$subagent-driven-development` when installed. Other runtimes use their native skill mechanism.

Then follow it to dispatch the implementation subagent for this item.

## Constraints specific to autodev

When the subagent-driven-development skill asks you to construct the dispatch, apply these autodev-specific constraints on top of its guidance:

- **Role: `worker` (required, explicit).** This is execution against a well-specified plan. Resolve its runtime binding through [runtime.md](runtime.md); do not hardcode a provider model here.
- **Subagent reads spec + plan files itself** — don't paste them into the prompt. The subagent should have the same source-of-truth view you do.
- **Subagent does NOT open the PR** — the orchestrator handles that in [ship.md](ship.md). State this explicitly in the prompt.
- **Subagent reports under 250 words:** branch + commit SHA, test results (count + pass/fail), and any deviations from the plan.
- **Deviations are persisted, not just reported.** The subagent writes `<run-dir>/items/<id>-notes.md` (implementation notes): one bullet per deviation from the plan — what changed, why, `conservative|aggressive`. No deviations → the file contains exactly `No deviations.` The file is mandatory either way; the ephemeral report is not the record.
- **Branch is already created** (see [branch.md](branch.md)); the subagent confirms with `git branch --show-current`.

See [subagent-prompts.md](subagent-prompts.md) for the implementation prompt template that bakes in these constraints.

## After dispatch returns

- Read the subagent's report
- Verify `<run-dir>/items/<id>-notes.md` exists (dispatch a one-line fix if the subagent forgot it)
- If deviations from plan are flagged: triage them now, before opening a PR — small ones, update the spec/plan to match; large ones, treat as a finding and decide whether to redo. Record the triage outcome as a trailing line on each bullet in `items/<id>-notes.md` (`→ triage: spec updated | redone | accepted`)
- If tests didn't pass: do NOT proceed to ship. Either dispatch a fix subagent or fix inline, then re-verify

## Output

Update PROGRESS.md impl column to ✅. Proceed to [ship.md](ship.md).
