# Cost / Budget Guardrails

## Per-item estimate (backlog mode)

Each item costs roughly:

- 1 spec `author` — [spec.md](spec.md)
- 1 grill `author` — [grill.md](grill.md)
- 1 plan `author` — [plan.md](plan.md)
- 1 implementation `worker` — [implement.md](implement.md)
- 1 drift `reviewer` — [drift-check.md](drift-check.md)
- 1 QA **OR** verify `reviewer` — exactly one per project type
- 1 in-flow review verdict — captured by ship; a `reviewer` fallback runs inside ship when needed
- 1 PR-review `reviewer` — canonical skill or direct independent review
- ≥0 fix `worker` dispatches — no retry budget; rerun only failing verdict producers

**Total: ~7+ direct dispatches per item** (3 authoring + 4 or more execution/review), plus any fan-out performed by installed ship or review skills and ongoing orchestrator work. Actual cost depends on the role bindings recorded in `MASTER-PLAN.md`.

## Single-task estimate (spec / plan modes)

Roughly **60–90%** of a backlog-mode item's cost (spec mode ≈ 85%, plan mode ≈ 57%):

- **spec mode**: skips spec and grill. Keeps one `author` plan dispatch plus the worker/reviewer pipeline. ~5+ direct dispatches.
- **plan mode**: skips spec, grill, and plan. Keeps the worker/reviewer pipeline. ~4+ direct dispatches.

Single-task runs also skip Phase 1 decomposition work (degenerate N=1) — additional ~10-20K orchestrator token savings. Doc-sync still runs in Phase 3 for single-task modes (typically a no-op in plan mode since grill was skipped; also lightweight in spec mode now that grill is ⏭️ — Phase 3 doc-sync catches any CONTEXT.md / ADR gaps).

## Scale estimate

- 1-item spec mode run: ~5-7 direct dispatches + ~60-100K orchestrator tokens
- 1-item plan mode run: ~4-6 direct dispatches + ~50-90K orchestrator tokens
- 9-item backlog: ~80-100 direct dispatches + ~250K orchestrator tokens. Scale linearly from there.

The quality-gate additions roughly **double** backlog-mode per-item cost compared to the pre-quality-gates contract. The trade is: fewer escapes, less rework, durable docs.

## Warn before starting big runs

If the input has **≥ 5 items** (backlog mode), warn the user in the **first response** about the projected dispatch count and configured role bindings. Quote token or currency estimates only when current runtime pricing and expected token usage are actually known.

Single-task runs (spec / plan modes) don't need an upfront warning — the cost ceiling is low and predictable.

## Soft ceilings

Declare a token/cost ceiling upfront (e.g. 500K tokens for a typical backlog). If you approach it, STOP — see [stop-conditions.md](stop-conditions.md). Resume after confirmation.

Hidden cost drivers to flag explicitly:

- Items with high test-suite cost (full e2e runs every QA pass)
- Items requiring multiple fix iterations (architectural surprises)
- Cross-cutting Phase 3 validation on a large feature branch — see [final-validation.md](final-validation.md)
