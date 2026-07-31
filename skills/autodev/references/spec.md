# Phase 2 · Step 1 — Per-Item Spec

Goal: produce `items/<id>-spec.md` — a written contract for what "done" means for this one item, before any planning or coding.

## Per-mode behavior

| Mode | Action | Skill invocation | Role |
|------|--------|------------------|----------------|
| **backlog** | Dispatch an `author` that writes `items/<id>-spec.md` | Use `brainstorming` when installed; otherwise follow this bundled contract | `author` |
| **spec** | Already done in Phase 1 — the user's spec was copied to `items/001-spec.md`. Confirm the file exists; re-read it. Mark PROGRESS spec column ⏭️ (user-provided) | none — user authored it | n/a — no dispatch |
| **plan** | Already done in Phase 1 — a 5-line stub was synthesized to `items/001-spec.md`. Re-read it; if the plan reveals constraints the stub missed, append them inline (one-line edits, no brainstorming) | none — input is a plan | n/a — no dispatch |

## REQUIRED DISPATCH (backlog mode)

In **backlog** mode, the orchestrator dispatches an `author` that uses `brainstorming` when installed and writes the spec. If the skill is unavailable, the author follows this file and the template directly.

```
Dispatch(role="author", ...)
```

See [subagent-prompts.md](subagent-prompts.md) → "Spec" for the full template.

**Why dispatched and not inline:** dispatching keeps the authoring turn isolated from the orchestrator's context. The `author` role provides the high-reasoning configuration selected in [runtime.md](runtime.md).

**Why the brainstorming method is still required:** it governs *how* to explore written intent before producing the spec. If the skill is absent, preserve that method using the bundled prompt rather than skipping it.

Apply brainstorming to *this single item*, not the whole backlog (the backlog-level intent was already locked in Phase 1's MASTER-SPEC).

## Why spec/plan modes skip dispatch entirely

The user already did the requirements-gathering work — that's what their spec file *is*. Re-brainstorming on top of it would either rubber-stamp the input (wasted turns) or quietly drift from it (silently changing user-authored requirements). Trust the input as source of truth; if it has gaps, the plan phase or QA phase will surface them. No subagent dispatch is needed for these modes — confirming the file exists is the whole step.

## Spec contents

`items/<id>-spec.md` MUST contain:

- **Goal** — one paragraph, what success looks like in the user's words
- **Acceptance criteria** — bulleted, each one independently verifiable (these drive QA in [qa.md](qa.md))
- **Non-goals** — explicit list of what's out of scope, so QA and review don't ding you for missing them
- **Constraints** — perf budgets, public-API stability, dependency rules, security boundaries
- **Open questions resolved during brainstorming** — record decisions and *why*, so a fresh session knows the rationale (backlog mode only)

In **spec mode**, the user's file already satisfies most of this — don't rewrite it. In **plan mode**, the synthesized stub is minimal by design; the plan itself carries the detail.

## When to skip the brainstorming invocation (backlog mode)

Almost never. The only legitimate skip:

- The item is a literal one-line content edit (typo fix, link target swap, version bump in a single file) AND the MASTER-SPEC already captured the full intent. In this case, the orchestrator may write the 3-line spec inline without dispatching.

In every other case — including "this looks like a simple refactor" — dispatch the spec subagent. Refactors are where unstated intent bites hardest.

### Prescriptive backlogs do NOT justify skipping

A pre-decomposed source backlog — items already broken out, each with goal-shaped bullets, sometimes even with acceptance criteria — looks tempting to use as `items/<id>-spec.md` directly. **Do not.** The backlog format captured backlog-level intent (which item is in scope, in what order, with what dependencies). It did not capture item-level intent (what does "done" mean for *this* item, against *this* spec, with *these* acceptance criteria). Brainstorming runs against the backlog's item-level description, not as a replacement for it.

The failure mode this prevents: orchestrator reads a backlog with spec-shaped bullets, decides "this *is* the spec," writes the bullets verbatim to `items/<id>-spec.md`, and ships against requirements that were never actually pinned down. Plan, impl, and QA then drift through the under-specified parts without the orchestrator noticing.

If the source genuinely is already an item-level spec — as in **spec mode** with a single feature, not backlog mode with N items — then mode detection should have classified it as **spec**, not **backlog**. If you're in backlog mode, dispatch.

## Red flags in your own reasoning

| Thought | Reality |
|---------|---------|
| "I'll just brainstorm inline to save the dispatch cost" | Inline pollutes the orchestrator's context and bypasses the isolated `author` contract. Dispatch when the runtime supports it; generic runtimes may execute directly but must preserve the author prompt and artifacts. |
| "I already know what they want" (backlog mode) | The MASTER-SPEC captured intent at the backlog level; the per-item spec needs item-level intent. Dispatch. |
| "Brainstorming will slow me down" | Re-doing impl after a wrong spec is far slower. |
| "The user told me to be autonomous, so don't brainstorm" | Brainstorming runs in-subagent against the written input; it doesn't require user turns. |
| "The user's spec has gaps — let me brainstorm to fill them" (spec mode) | No. Trust the input. If gaps surface during planning or QA, address them there with a one-line spec amendment. |

## Output

Spec file at `<run-dir>/items/<id>-spec.md`. Commit (with the plan from [plan.md](plan.md), or alone if plan isn't ready yet). Update PROGRESS.md spec column to ✅ (backlog mode) or ⏭️ (spec/plan modes — user-provided).
