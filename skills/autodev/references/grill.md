# Phase 2 · Step 1.5 — Grill (Spec hardening + doc sync)

Goal: harden `items/<id>-spec.md` against the project's domain model **before** the plan phase reads it. Update `CONTEXT.md` and `docs/adr/` inline as decisions crystallize. This is the per-item gate that protects goals 2 (no plan→impl drift) and 3 (docs stay current).

## Per-mode behavior

| Mode | Action | Skill invocation | Role |
|------|--------|------------------|----------------|
| **backlog** | Dispatch an `author` in **auto-accept mode**; refine spec; commit doc updates | Use `grill-with-docs` when installed; otherwise follow this bundled contract | `author` |
| **spec** | ⏭️ Pre-completed. Optional in **interactive mode only** when explicitly requested. | none in autonomous runs; canonical skill or bundled contract when requested | n/a autonomous; `author` interactive |
| **plan** | Skip — the user authored the plan; the spec is a 5-line stub. Grilling a stub would invent decisions the user didn't make. Mark PROGRESS Grill column ⏭️ | none | n/a |

## Why grill is optional in spec mode

In case 2 (spec mode), grill is **pre-completed ⏭️** — not dispatched. The user is assumed to have already grilled their own spec before invoking autodev. Autonomously re-grilling a user-authored spec is dangerous: it makes a unilateral judgment call on content the user authored, and can silently rewrite intent without a human in the loop.

Any CONTEXT.md / ADR gaps left by a skipped grill are caught by the run-level doc-sync gate in Phase 3 — that gate was designed for exactly this case.

**Interactive exception:** the user may explicitly request grill in interactive mode (e.g. "grill my spec first"). The orchestrator may honor that request. It must **never** decide on its own that grilling would be useful — that decision belongs to the user.

This reverses PLAN-quality-gates.md decision #1. See [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Confirmed decisions" #1 for the locked answer (grill pre-completed in spec mode; auto-runs in backlog mode only).

## REQUIRED DISPATCH (backlog mode; interactive spec/plan only if user explicitly requests)

```
Dispatch(role="author", ...)
```

See [subagent-prompts.md](subagent-prompts.md) → "Grill" for the full template.

**Why dispatched and not inline:** grilling is judgment-heavy work that lands directly in CONTEXT.md and ADRs. The isolated `author` role protects downstream terminology and planning quality regardless of runtime.

**Why `grill-with-docs` is still required inside the subagent:** the skill governs *how* to challenge a spec against the existing domain (glossary checks, scenario probing, ADR cadence rules). Without it the subagent would either rubber-stamp the spec or write off-format ADRs.

## Auto-accept override (autodev-specific)

The `grill-with-docs` skill defaults to interactive Q&A — "ask the questions one at a time, waiting for feedback on each question before continuing." **There is no user in this loop.** Override:

- For every question the skill would have asked, the subagent **auto-accepts its own recommended answer** (the skill already requires "for each question, provide your recommended answer").
- Doc updates happen inline as decisions crystallize (per the skill's normal cadence).
- After all questions are answered, the subagent **refines `items/<id>-spec.md` in place**:
  - appends a `## Resolved decisions` section listing every Q/A pair
  - strikes through any spec lines that turned out wrong (`~~old~~ — corrected by grill: <one-line rationale>`)
  - never deletes the original — strike-through preserves provenance
- All doc + spec changes go into **one commit** with message `grill(<id>): refine spec + sync docs`.
- **Unknowns ledger (mandatory):** every auto-accepted decision is by definition a decision the user never saw. After writing the verdict file, the subagent appends one session block to `<run-dir>/UNKNOWNS.md` → `## Decision Review Queue` — one table row per resolved question: short question, decided answer, 中文一句话 (what was decided and why, in plain Chinese), empty `Understood?` column. This is how the user reviews AFK-run decisions on their weekly cadence; skipping it silently accumulates design decisions nobody can defend.

## Outputs (in order)

1. `CONTEXT.md` updated or created — glossary entries for resolved terms.
2. `docs/adr/*.md` created where the grill skill's three-of-three rule applies (hard-to-reverse + surprising + real trade-off).
3. `items/<id>-spec.md` refined in place.
4. `items/<id>-grill.md` verdict file (format below).
5. Session block appended to `<run-dir>/UNKNOWNS.md` Decision Review Queue (all auto-accepted decisions, 中文一句话 each).
6. One commit landing 1–4 (the ledger lives outside the repo — not committed here).

## Verdict file (`items/<id>-grill.md`)

First line MUST be `Verdict: PASS` so the [merge.md](merge.md) gate can `grep -q "^Verdict: PASS"`.

```
Verdict: PASS
Subagent: <model>
Questions resolved: <N>
Docs touched:
  - CONTEXT.md (commit <SHA>)
  - docs/adr/0007-<slug>.md (created, commit <SHA>)
Spec refined: items/<id>-spec.md (commit <SHA>)

## Resolved decisions
- Q: <question the skill would have asked>
  A: <auto-accepted recommendation>
  Rationale: <one line>
  Doc impact: <CONTEXT.md term | ADR-<N> | none>
```

`Verdict: FAIL` is reserved for the case where grill detected a fundamental contradiction between the spec and a load-bearing ADR or the current code that cannot be resolved by writing docs. FAIL routes through [triage-fix.md](triage-fix.md) → human-review escalation.

## Red flags

| Thought | Reality |
|---------|---------|
| "The spec looks clean, skip grill" | grill catches drift you can't see — domain terms that conflict, decisions that already have ADRs, scenarios the spec didn't enumerate. Dispatch. |
| "There's no `CONTEXT.md`, skip grill" | `grill-with-docs` creates `CONTEXT.md` lazily when the first term is resolved. Lack of prior docs is the *strongest* reason to grill — the project hasn't written down its language yet. |
| "I'll let the plan subagent handle terminology drift" | Plans inherit drift; they don't fix it. Drift must be resolved at the spec layer before plan authoring, or it cascades. |
| "Auto-accept is just rubber-stamping" | No — the skill's recommended answer is grounded in codebase exploration the subagent already did. Auto-accept replaces "user confirms" with "skill commits to its own analysis." |
| "I'll grill in plan mode too, to be safe" | Don't. The plan-mode spec is a 5-line stub; grilling a stub would invent decisions the user didn't make. |
| "The spec looks under-grilled — I'll auto-invoke grill in spec mode to be safe" | **NO.** In autonomous spec-mode runs, grill is pre-completed ⏭️. The orchestrator cannot make this judgment call on a user-authored spec. Autonomously re-grilling silently rewrites user intent without a human in the loop. Only the user can invoke grill, and only explicitly in interactive mode. |

## Output

1. Verify `<run-dir>/items/<id>-grill.md` exists and `grep -q "^Verdict: PASS"` succeeds.
2. Update PROGRESS.md Grill column to ✅ in backlog mode, or in the explicitly requested interactive exception. Autonomous spec and plan modes remain pre-completed ⏭️.
3. Mark `<id>-grill` complete in PROGRESS.md and mirror it to the runtime task API when available.
4. Proceed to [plan.md](plan.md) — the plan subagent now reads the **refined** spec.
