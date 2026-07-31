# Design — Autodev Case 2: Grill Optional / Interactive-Only

**Date:** 2026-05-22  
**Status:** approved  
**Scope:** autodev skill — 8 reference files + SKILL.md  
**Companion docs:** [PLAN-mode-completion.md](PLAN-mode-completion.md) (decisions #1, #4), [autodev-workflow.html](autodev-workflow.html)

---

## Problem

The autodev skill currently auto-invokes `grill-with-docs` in **spec mode (Case 2)** as the first authoring dispatch. This was codified in PLAN-quality-gates.md decision #1. The user has now reversed that decision: the user assumes they have **already grilled their own spec** before invoking autodev. Autonomously re-grilling a user-authored spec is dangerous — it can silently rewrite intent without a human in the loop.

---

## Decision

**Case 2 (spec mode) enters at `plan`, not `grill`.**

- Grill is **pre-completed ⏭️** in all autonomous spec-mode runs.
- Grill is **optional in interactive mode only** — the user may explicitly request it; the orchestrator must **never** auto-invoke it.
- Grill runs **automatically only in backlog mode** (Case 3), where specs are machine-authored and grilling is part of the spec-authoring cycle.
- Plan mode (Case 1) retains its existing skip (grill is always ⏭️ — stub is too thin).

This is documented in [PLAN-mode-completion.md](PLAN-mode-completion.md) → Confirmed decisions #1.

**Definition — "interactive mode":** the user is present in the session and explicitly types a grill request (e.g. "grill my spec first", "run grill before planning") before or at the point autodev would dispatch the plan subagent. The orchestrator may honor that request. It must **never** decide on its own that grilling would be useful.

---

## Architecture

### Before (current state)

```
Case 1 (plan):   spec ⏭️ → grill ⏭️ → plan ⏭️ → [impl entry]
Case 2 (spec):   spec ⏭️ → grill 🔄 (auto, ENTRY) → plan → impl
Case 3 (backlog): spec → grill 🔄 (auto) → plan → impl
```

### After (target state)

```
Case 1 (plan):   spec ⏭️ → grill ⏭️ → plan ⏭️ → [impl entry]
Case 2 (spec):   spec ⏭️ → grill ⏭️ → plan 🔄 (ENTRY) → impl
Case 3 (backlog): spec → grill 🔄 (auto) → plan → impl
```

The post-ship quality loop (drift → ship → (qa⊕verify) ‖ pr-review → fix → merge) is **unchanged** in all three modes.

---

## Files to change (8 files + SKILL.md)

### Apply order

Apply in this order to avoid forward-reference inconsistencies:

1. `references/grill.md`
2. `references/mode-spec.md`
3. `references/decompose.md`
4. `references/phase-gate.md`
5. `references/merge.md`
6. `references/red-flags.md`
7. `references/cost-budget.md`
8. `SKILL.md`

---

### 1. `references/grill.md`

**Per-mode table — spec row:**

| Before | After |
|--------|-------|
| "Dispatch grill subagent (auto-accept); MUST invoke grill-with-docs; model=opus" | "⏭️ pre-completed. User has already grilled their own spec. Optional in **interactive mode only** when user explicitly requests. **Orchestrator MUST NOT auto-invoke.**" |

**"Why spec mode now runs grill" section:** Full rewrite explaining the reversal.

New rationale text:
> Spec-mode grill was originally required to produce inline CONTEXT.md / ADR commits before the plan phase. That requirement is superseded: (a) the user is assumed to have already grilled their spec; (b) autonomously re-grilling user-authored content risks silently rewriting intent without a human in the loop; (c) any doc-sync gaps are caught by the run-level doc-sync gate in Phase 3. The orchestrator is prohibited from making the autonomous decision to grill. Only the user, explicitly, in interactive mode, may invoke grill for spec or plan modes.

**Red-flags section in grill.md:** Add row:
> "The spec looks under-grilled — I'll invoke grill to be safe" → **NO.** In autonomous runs, grill is pre-completed ⏭️ in spec mode. The orchestrator cannot make this judgment call on a user-authored spec. Only the user can request grill in interactive mode.

---

### 2. `references/mode-spec.md`

**Entry contract section:**

Before: "The orchestrator's first authoring dispatch is `grill` via Opus `grill-with-docs` — not `plan`."  
After: "The orchestrator's first authoring dispatch is `plan` via Opus `superpowers:writing-plans`. Grill is pre-completed `⏭️` — the user is assumed to have already grilled their spec. The orchestrator **must not** auto-invoke grill."

**Entry contract task table:**

| Task | Before | After |
|------|--------|-------|
| `001-spec` | completed ⏭️ | completed ⏭️ (unchanged) |
| `001-grill` | pending → dispatched (ENTRY) | completed ⏭️ (`⏭️ user-grilled`) |
| `001-plan` | pending → dispatched after grill | pending → dispatched (**ENTRY**) |

**Phase 2 sequence box:**

Before: `spec (⏭️) → grill (Opus auto-accept, ENTRY) → plan (Opus) → branch → impl …`  
After: `spec (⏭️) → grill (⏭️) → plan (Opus writing-plans, ENTRY) → branch → impl …`

**Phase 2 table — grill row:**

Before: "Opus `grill-with-docs` in auto-accept mode"  
After: "⏭️ pre-completed — user-grilled. Optional interactive only. No verdict file required."

**Loop exit contract:** Remove `items/001-grill.md` from the required file list. Add note: "grill.md absent OK in spec mode — PROGRESS shows ⏭️ user-grilled."

**Links table — grill.md row:** Change from "ENTRY — Opus grill-with-docs" to "Optional (interactive only) — never auto-invoked in autonomous runs."

**`phase-gate.md` link note:** Remove the claim "no absence-OK exceptions in spec mode" — spec mode now has one (grill).

---

### 3. `references/decompose.md`

**PROGRESS.md "Required contents" paragraph (grill column note):**

Before: "Spec mode runs grill normally — its column starts ⏳ and progresses to ✅ on PASS."  
After: "Spec mode pre-completes grill with ⏭️ (user has already grilled; orchestrator must not auto-invoke). Backlog mode runs grill automatically — column starts ⏳."

**Single-task path: spec mode section:**

Before: "Grill still runs in spec mode (decision #1). This is different from earlier behavior — the spec column is ⏭️ (user-authored) but the grill column starts ⏳ and progresses to ✅ on PASS."  
After: "Grill is **pre-completed** in spec mode. The grill column is pre-filled ⏭️ alongside spec. The orchestrator must not dispatch grill — it would be an autonomous decision on user-authored content. If the user wants grill, they invoke it explicitly in interactive mode."

**MASTER-PLAN.md "Required contents" paragraph — skill skips line:**

Before: "Spec mode also runs grill (decision #1). Neither single-task mode performs the case-3 backlog-level decomposition."  
After: "Spec mode pre-completes grill ⏭️ alongside spec — neither single-task mode performs the case-3 backlog-level decomposition."

---

### 4. `references/phase-gate.md`

**Absence-OK gates section:**

Before: "`items/<id>-grill.md` absence is OK iff PROGRESS shows `⏭️ user-authored input` in the grill column. This applies in **plan mode only**."  
After: "`items/<id>-grill.md` absence is OK iff PROGRESS shows `⏭️` in the grill column. This applies in **plan mode AND spec mode** (both pre-complete grill in autonomous runs). Backlog mode always runs grill automatically; absence is a gate error in backlog mode."

**Phase transition table — grill row:**

Before: "grill (spec AND backlog)"  
After: "grill (backlog only in autonomous runs; absence OK in spec + plan modes when PROGRESS shows ⏭️)"

**Hard prohibition code block:**

Before:
```bash
if [ "<mode>" = "spec" ] || [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

After:
```bash
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

---

### 5. `references/merge.md`

**Upstream artifact checks — grill block:**

Before:
```bash
if [ "<mode>" = "spec" ] || [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

After:
```bash
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

**Comment on the grill block:** Update from "spec and backlog modes — skipped in plan mode only" to "backlog mode only — skipped (⏭️) in spec and plan modes."

---

### 6. `references/red-flags.md`

**Two existing rows to narrow to backlog-only:**

| Row | Before | After |
|-----|--------|-------|
| "Spec looks clean — skip grill" | Implies grill must run in all modes | Narrow: applies to **backlog mode**; label explicitly "backlog mode — grill is required" |
| "No CONTEXT.md — skip grill" | Same implication | Same narrowing |

**New row to add:**

| Thought | Reality |
|---------|---------|
| "The spec looks under-grilled — I'll auto-invoke grill for safety in spec mode" | **NO.** In autonomous spec mode runs, grill is pre-completed ⏭️. The orchestrator cannot make this judgment call on a user-authored spec. Unilaterally grilling a user's spec risks silently rewriting their intent. Only the user can trigger grill, and only in interactive mode. |

---

### 7. `references/cost-budget.md`

Two concrete edits (both in the "Single-task estimate" section, lines 23–26):

**Edit A — spec mode cost line:**

Before: "spec mode: skips the spec subagent (brainstorming, saves 1 Opus dispatch); **grill still runs** (plan decision #1). Keeps grill (Opus), plan (Opus), and all Sonnet dispatches. ~6+ direct dispatches (2 Opus + 4+ Sonnet)."

After: "spec mode: skips the spec subagent (brainstorming) AND grill (both ⏭️ pre-completed). Keeps plan (Opus) and all Sonnet dispatches. ~5+ direct dispatches (1 Opus + 4+ Sonnet). Add 1 Opus if user explicitly invokes grill in interactive mode."

**Edit B — doc-sync note:**

Before: "typically a no-op in plan mode since grill was skipped, and lightweight in spec mode since grill produced inline CONTEXT/ADR commits"

After: "typically a no-op in plan mode since grill was skipped; also lightweight in spec mode now that grill is ⏭️ — doc-sync in Phase 3 catches any CONTEXT.md / ADR gaps"

**Edit C — scale estimate table:**

Before: "1-item spec mode run: ~6-8 direct dispatches"

After: "1-item spec mode run: ~5-7 direct dispatches"

---

### 8. `SKILL.md`

**Mode index table:**

| Mode | Before (entry point col) | After |
|------|--------------------------|-------|
| spec | `` `grill` via Opus `grill-with-docs` (spec pre-completed ⏭️) `` | `` `plan` via Opus `superpowers:writing-plans` (spec + grill pre-completed ⏭️) `` |

**Contract bullet (line ~53):**

Before: "Every IN-scope item gets spec → grill (spec & backlog modes) → plan …"  
After: "Every IN-scope item gets spec → grill (backlog mode only; optional/interactive in spec/plan — orchestrator never auto-invokes) → plan …"

**Required skills table — grill row:**

Before: "skipped in **plan** mode only; runs in spec and backlog modes"  
After: "skipped in **spec** and **plan** modes (auto-runs); runs in **backlog** mode automatically; may run in spec/plan in interactive mode when user explicitly requests — **orchestrator MUST NOT auto-invoke**"

**Per-phase task graph table — grill row:**

Before: "Spec hardening + doc sync (skipped task in plan mode only; runs in spec + backlog modes)"  
After: "Spec hardening + doc sync (backlog mode only — auto-run; pre-completed ⏭️ in spec and plan modes)"

**State machine comment — grill step:**

Before: "grill step (spec and backlog modes — skipped in plan mode)"  
After: "grill step (backlog mode only — pre-completed ⏭️ in spec and plan modes; interactive-only exception not shown)"

**Phase 2 loop step 2:**

Before: "invoke `grill-with-docs` in auto-accept mode unless mode is plan; refines spec + syncs CONTEXT.md/ADRs (runs in spec AND backlog modes)"  
After: "invoke `grill-with-docs` in auto-accept mode **only in backlog mode**; skip (⏭️) in spec and plan modes. Do NOT auto-invoke in spec or plan mode even if the spec looks under-grilled."

---

## Acceptance criteria

- [ ] `references/grill.md` per-mode table spec row says ⏭️ with interactive-only note
- [ ] `references/mode-spec.md` entry contract says plan is ENTRY, grill is ⏭️
- [ ] `references/phase-gate.md` hard-prohibition code checks grill only for backlog mode
- [ ] `references/merge.md` grill artifact check gates only on backlog mode
- [ ] `references/decompose.md` PROGRESS grill column pre-filled ⏭️ for spec mode
- [ ] `references/red-flags.md` new row added; existing grill rows narrowed to backlog
- [ ] `SKILL.md` mode index, contract, required skills table, task graph, state machine all updated
- [ ] No file still says "grill runs in spec mode" or "spec and backlog modes" for the grill dispatch

## Out of scope

- The post-ship gates (drift, ship, qa/verify, pr-review, fix, merge) — unchanged
- Backlog mode grill behavior — unchanged (auto-runs as before)
- Plan mode grill behavior — unchanged (always ⏭️)
- The `grill-with-docs` skill itself — not modified; only autodev's invocation policy changes
