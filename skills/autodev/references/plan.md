# Phase 2 · Step 2 — Per-Item Plan

Goal: produce `items/<id>-plan.md` — a step-by-step implementation plan derived from the spec, concrete enough that a `worker` can execute it verbatim.

## Per-mode behavior

| Mode | Action | Skill invocation | Role |
|------|--------|------------------|----------------|
| **backlog** | Dispatch an `author` against `items/<id>-spec.md` and write `items/<id>-plan.md` | Use `writing-plans` when installed; otherwise follow this bundled contract | `author` |
| **spec** | Same as backlog — the user-provided spec is the input | Use `writing-plans` when installed; otherwise follow this bundled contract | `author` |
| **plan** | Already done in Phase 1 — the user's plan was copied to `items/001-plan.md`. Confirm the file exists; re-read it. Mark PROGRESS plan column ⏭️ (user-provided) | none — user authored it | n/a — no dispatch |

## REQUIRED DISPATCH (backlog and spec modes)

In **backlog** and **spec** modes, the orchestrator dispatches an `author`. The author uses `writing-plans` when installed and otherwise produces the required structure directly.

```
Dispatch(role="author", ...)
```

See [subagent-prompts.md](subagent-prompts.md) → "Plan" for the full template.

**Why dispatched and not inline:** dispatching keeps plan authoring isolated. The `author` role supplies the strong reasoning binding chosen in [runtime.md](runtime.md); generic runtimes may execute directly while preserving the same contract.

**Why the writing-plans method is still required:** the method encodes the right granularity, ordering, and verification points. If the canonical skill is absent, the bundled requirements prevent these failures:

- Steps too vague for an impl agent to execute without improvising
- Missing verification commands (so impl looks done but isn't)
- Out-of-order steps that fail mid-execution

Apply writing-plans to *this single item*, using `items/<id>-spec.md` as input.

## Why plan mode skips dispatch entirely

The user already produced a plan with file paths, exact commands, and verification points — that's what triggered plan-mode detection in the first place. Re-running writing-plans over it would either rubber-stamp the input (wasted turns and tokens) or rewrite it in a different voice (silently changing the user's exact steps, which is what they cared most about preserving). Trust the input as source of truth.

If the user's plan has gaps that surface during impl, the orchestrator amends `items/001-plan.md` inline before dispatching the impl subagent — do not regenerate the whole plan from scratch.

## Plan contents

`items/<id>-plan.md` MUST contain:

- **Exact files to create/modify** — absolute or repo-relative paths
- **Exact code or content** — no placeholders, no "TBD", no "// add logic here"
- **Exact commands to run** — with expected output where verifiable
- **Bite-sized steps** — one action per step
- **TDD where applicable** — if the item is code with logic, plan tests first; skip tests if it's pure content/docs
- **Verification points** — after which steps to run tests/builds, and what passing looks like

In **plan mode**, the user's file should already satisfy this. If it doesn't (e.g. missing verification points), the orchestrator adds them inline as one-line amendments rather than regenerating.

## Resume case

If `items/<id>-plan.md` already exists from a prior run, skip re-dispatch — read it and proceed to [branch.md](branch.md). Plans are durable on disk by design. This applies in all modes.

## Red flags in your own reasoning

| Thought | Reality |
|---------|---------|
| "I'll write the plan inline to save the dispatch cost" | Inline bypasses the isolated `author` contract. Dispatch when supported; generic runtimes may execute directly but must preserve the plan requirements and evidence. |
| "I can just outline this in my head" (backlog/spec) | The subagent in [implement.md](implement.md) reads the file, not your head. |
| "Step 4 is obvious, I'll leave it vague" (backlog/spec) | Subagents under-improvise *and* over-improvise — both hurt. Be exact. |
| "I'll figure out the test strategy as I go" (backlog/spec) | TDD ordering belongs in the plan, before any code. |
| "The user's plan is missing something; let me regenerate it" (plan mode) | No. Amend inline. The user picked plan mode to preserve their exact wording. |

## Output

Plan file at `<run-dir>/items/<id>-plan.md`. Commit (with the spec, or alone). Update PROGRESS.md plan column to ✅ (backlog/spec modes) or ⏭️ (plan mode — user-provided). Proceed to [branch.md](branch.md).
