# Autodev Case 2 Grill Optional — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Update the autodev skill so Case 2 (spec mode) enters at `plan` instead of `grill`, and grill is pre-completed ⏭️ in all autonomous spec-mode runs (interactive-only exception documented, orchestrator never auto-invokes).

**Architecture:** Eight targeted text edits across reference files applied in dependency order (grill.md first, SKILL.md last). Each edit replaces a specific old string with a new string. No new files. No structural changes to the post-ship quality loop.

**Tech Stack:** Markdown files only. Verification via `grep`. No git repo present — no commits needed.

---

## File map

| File | What changes |
|------|--------------|
| `references/grill.md` | spec row → ⏭️; "Why spec mode now runs grill" section → reversed rationale; new red flag |
| `references/mode-spec.md` | entry contract → plan (not grill); task table; sequence box; grill row; exit contract; links table |
| `references/decompose.md` | PROGRESS grill column note; single-task spec mode section; MASTER-PLAN.md skill skips line |
| `references/phase-gate.md` | absence-OK gate; phase table grill row; hard-prohibition code |
| `references/merge.md` | grill block comment + condition |
| `references/red-flags.md` | narrow 2 existing grill rows; add 1 new row |
| `references/cost-budget.md` | spec mode cost line; doc-sync note; scale estimate |
| `SKILL.md` | mode index; contract bullet; required skills table; task graph; state machine; phase 2 loop |

---

## Task 1: `references/grill.md` — per-mode table + rationale section + red flag

**Files:**
- Modify: `references/grill.md`

- [ ] **Step 1: Verify spec row current text**

```bash
grep -n "Dispatch a grill subagent" /Users/snow/.claude/skills/autodev/references/grill.md
```

Expected: line 10 returned with match.

- [ ] **Step 2: Replace spec row in per-mode table**

Old (exact):
```
| **spec** | Dispatch a grill subagent that invokes `grill-with-docs` in **auto-accept mode**; refines spec; commits doc updates | **MUST invoke `grill-with-docs`** (inside the subagent) | `opus` |
```

New:
```
| **spec** | ⏭️ Pre-completed. User has already grilled their own spec. Optional in **interactive mode only** when user explicitly requests. **Orchestrator MUST NOT auto-invoke.** | none (autonomous runs); `grill-with-docs` only if user explicitly requests in interactive mode | n/a (autonomous); `opus` (interactive) |
```

- [ ] **Step 3: Verify old spec row gone**

```bash
grep -c "Dispatch a grill subagent" /Users/snow/.claude/skills/autodev/references/grill.md
```

Expected: `0`

- [ ] **Step 4: Replace "Why spec mode now runs grill" section**

Old (exact, lines 13–19):
```
## Why spec mode now runs grill

In case 2 (spec mode), grill is the **first authoring dispatch** — not plan. The user authored the spec, but `grill-with-docs` refines it against the project's domain model and produces the inline `CONTEXT.md` / ADR commits that the merge gate's doc-sync step relies on. Skipping grill in spec mode leaves doc-sync without inputs and erodes the case-2/case-3 invariant that "every functional change has matching doc coverage."

This overrides PLAN-quality-gates.md decision #1. See [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Confirmed decisions" #1 for the locked answer (grill runs in case 2 and case 3, not just 3).

The "Auto-accept override" section below is what makes this safe: the subagent commits to its own analysis instead of silently rewriting user intent, and user provenance is preserved via strike-through in the refined spec (never deletion).
```

New:
```
## Why grill is optional in spec mode

In case 2 (spec mode), grill is **pre-completed ⏭️** — not dispatched. The user is assumed to have already grilled their own spec before invoking autodev. Autonomously re-grilling a user-authored spec is dangerous: it makes a unilateral judgment call on content the user authored, and can silently rewrite intent without a human in the loop.

Any CONTEXT.md / ADR gaps left by a skipped grill are caught by the run-level doc-sync gate in Phase 3 — that gate was designed for exactly this case.

**Interactive exception:** the user may explicitly request grill in interactive mode (e.g. "grill my spec first"). The orchestrator may honor that request. It must **never** decide on its own that grilling would be useful — that decision belongs to the user.

This reverses PLAN-quality-gates.md decision #1. See [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Confirmed decisions" #1 for the locked answer (grill pre-completed in spec mode; auto-runs in backlog mode only).
```

- [ ] **Step 5: Verify old section title gone**

```bash
grep -c "Why spec mode now runs grill" /Users/snow/.claude/skills/autodev/references/grill.md
```

Expected: `0`

- [ ] **Step 6: Add new red flag row to the Red flags table**

Find the last row in the Red flags table. The row before the closing is:
```
| "I'll grill in plan mode too, to be safe" | Don't. The plan-mode spec is a 5-line stub; grilling a stub would invent decisions the user didn't make. |
```

Replace with:
```
| "I'll grill in plan mode too, to be safe" | Don't. The plan-mode spec is a 5-line stub; grilling a stub would invent decisions the user didn't make. |
| "The spec looks under-grilled — I'll auto-invoke grill in spec mode to be safe" | **NO.** In autonomous spec-mode runs, grill is pre-completed ⏭️. The orchestrator cannot make this judgment call on a user-authored spec. Autonomously re-grilling silently rewrites user intent without a human in the loop. Only the user can invoke grill, and only explicitly in interactive mode. |
```

- [ ] **Step 7: Verify new red flag row present**

```bash
grep -c "auto-invoke grill in spec mode" /Users/snow/.claude/skills/autodev/references/grill.md
```

Expected: `1`

---

## Task 2: `references/mode-spec.md` — entry contract, sequence, exit contract, links

**Files:**
- Modify: `references/mode-spec.md`

- [ ] **Step 1: Replace entry contract opening**

Old (exact):
```
The orchestrator's **first authoring dispatch is `grill`** via Opus `grill-with-docs` — **not** `plan`. This overrides PLAN-quality-gates.md decision #1. Plan decision #1 in [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md).

Reason: `grill-with-docs` refines the user-authored spec against the domain model and produces the inline `CONTEXT.md` / ADR commits the merge gate's [doc-sync.md](doc-sync.md) relies on. Skipping grill leaves doc-sync without inputs and erodes the case-2/case-3 invariant that "every functional change has matching doc coverage."
```

New:
```
The orchestrator's **first authoring dispatch is `plan`** via Opus `superpowers:writing-plans`. Grill is pre-completed `⏭️` — the user is assumed to have already grilled their spec before invoking autodev. The orchestrator **must not** auto-invoke grill; that is a unilateral judgment call on user-authored content.

See [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md) → "Confirmed decisions" #1. Any CONTEXT.md / ADR gaps are caught by the Phase 3 run-level doc-sync gate.
```

- [ ] **Step 2: Verify old entry contract gone**

```bash
grep -c "first authoring dispatch is \`grill\`" /Users/snow/.claude/skills/autodev/references/mode-spec.md
```

Expected: `0`

- [ ] **Step 3: Replace entry contract task table rows for grill and plan**

Old (exact):
```
| `001-grill` | pending → dispatched | ENTRY — Opus `grill-with-docs` (auto-accept) |
| `001-plan` | pending → dispatched after grill | Opus `superpowers:writing-plans` |
```

New:
```
| `001-grill` | completed ⏭️ | `⏭️ user-grilled` — orchestrator must not auto-invoke |
| `001-plan` | pending → dispatched | Opus `superpowers:writing-plans` (**ENTRY**) |
```

- [ ] **Step 4: Replace Phase 2 sequence box**

Old (exact):
```
spec (⏭️ pre-completed) → grill (Opus auto-accept, ENTRY)
   → plan (Opus writing-plans)
```

New:
```
spec (⏭️ pre-completed) → grill (⏭️ pre-completed)
   → plan (Opus writing-plans, ENTRY)
```

- [ ] **Step 5: Replace Phase 2 table grill row**

Old (exact):
```
| grill | Opus `grill-with-docs` in auto-accept mode (see [grill.md](grill.md) → "Auto-accept override") | `items/001-grill.md` (`^Verdict: PASS`) |
```

New:
```
| grill | ⏭️ pre-completed — user-grilled. No verdict file required. Optional in interactive mode only. | — (absent by design; PROGRESS shows ⏭️) |
```

- [ ] **Step 6: Replace loop exit contract grill.md line**

Old (exact):
```
- `items/001-grill.md` — `^Verdict: PASS` (from Opus grill dispatch).
```

New:
```
- *(grill.md absent — PROGRESS shows ⏭️ user-grilled; absence-OK in spec mode)*
```

- [ ] **Step 7: Update merge gate description in loop exit contract**

Old (exact):
```
The merge gate ([merge.md](merge.md) → "Pre-merge check") checks `^Verdict: PASS|PASS-WITH-NITS` on each of `{grill, drift, ship, (qa|verify), review, pr-review}` plus `spec.md` + `plan.md` presence.
```

New:
```
The merge gate ([merge.md](merge.md) → "Pre-merge check") checks `^Verdict: PASS|PASS-WITH-NITS` on each of `{drift, ship, (qa|verify), review, pr-review}` plus `spec.md` + `plan.md` presence. Grill verdict is absence-OK in spec mode (PROGRESS shows ⏭️).
```

- [ ] **Step 8: Update links table grill.md row**

Old (exact):
```
| [grill.md](grill.md) | **ENTRY** — Opus `grill-with-docs` auto-accept; refines spec + inline CONTEXT/ADR commits |
```

New:
```
| [grill.md](grill.md) | Optional (interactive only) — **never auto-invoked** in autonomous runs; grill verdict absent-OK (PROGRESS ⏭️) |
```

- [ ] **Step 9: Update phase-gate.md link note in links table**

Old (exact):
```
| [phase-gate.md](phase-gate.md) | All artifacts required; no absence-OK exceptions in spec mode |
```

New:
```
| [phase-gate.md](phase-gate.md) | Grill verdict is absence-OK in spec mode (PROGRESS ⏭️); all other artifacts required |
```

- [ ] **Step 10: Final verification**

```bash
grep -c "first authoring dispatch is \`grill\`\|ENTRY — Opus \`grill-with-docs\`\|grill, drift, ship" /Users/snow/.claude/skills/autodev/references/mode-spec.md
```

Expected: `0`

---

## Task 3: `references/decompose.md` — PROGRESS note + single-task spec section

**Files:**
- Modify: `references/decompose.md`

- [ ] **Step 1: Replace grill column note in PROGRESS.md "Required contents"**

Old (exact):
```
The grill column is pre-filled ⏭️ only in **plan mode** (user-authored both spec stub and plan; grilling the 5-line stub would invent decisions the user didn't make). Spec mode runs grill normally — its column starts ⏳ and progresses to ✅ on PASS.
```

New:
```
The grill column is pre-filled ⏭️ in **plan mode AND spec mode** in autonomous runs (user has already grilled their own spec; orchestrator must not auto-invoke grill in spec mode). Backlog mode runs grill automatically — column starts ⏳ and progresses to ✅ on PASS.
```

- [ ] **Step 2: Verify old text gone**

```bash
grep -c "Spec mode runs grill normally" /Users/snow/.claude/skills/autodev/references/decompose.md
```

Expected: `0`

- [ ] **Step 3: Replace MASTER-PLAN.md skill skips line in single-task path section**

Old (exact):
```
**Spec mode runs both** brainstorming and writing-plans — only the spec-authoring step is short-circuited by the verbatim copy. Spec mode also runs grill (decision #1). Neither single-task mode performs the case-3 backlog-level decomposition (degenerate N=1).
```

New:
```
**Spec mode runs writing-plans** — only the spec-authoring step is short-circuited by the verbatim copy. Spec mode pre-completes grill ⏭️ alongside spec. Neither single-task mode performs the case-3 backlog-level decomposition (degenerate N=1).
```

- [ ] **Step 4: Replace single-task path spec mode section body**

Old (exact):
```
- Copy the user's spec verbatim to `items/001-spec.md`.
- **Grill still runs** in spec mode (decision #1). This is different from earlier behavior — the spec column is ⏭️ (user-authored) but the grill column starts ⏳ and progresses to ✅ on PASS.
- Plan-authoring (`items/001-plan.md`) is produced by the plan phase, NOT pre-written in this single-task copy step.
- `MASTER-PLAN.md` for spec mode does NOT skip brainstorming or writing-plans — both run. It only skips the case-3 backlog-level decomposition (degenerate N=1).
```

New:
```
- Copy the user's spec verbatim to `items/001-spec.md`.
- Grill is **pre-completed** in spec mode — the grill column is ⏭️ alongside spec. The orchestrator must not dispatch grill autonomously; unilaterally grilling a user-authored spec would silently rewrite their intent. If the user wants grill, they invoke it explicitly in interactive mode.
- Plan-authoring (`items/001-plan.md`) is produced by the plan phase, NOT pre-written in this single-task copy step.
- `MASTER-PLAN.md` for spec mode skips brainstorming AND grill (both ⏭️ in autonomous runs). It runs writing-plans. It only skips the case-3 backlog-level decomposition (degenerate N=1).
```

- [ ] **Step 5: Verify old text gone**

```bash
grep -c "Grill still runs" /Users/snow/.claude/skills/autodev/references/decompose.md
```

Expected: `0`

---

## Task 4: `references/phase-gate.md` — absence-OK gate + table row + hard-prohibition code

**Files:**
- Modify: `references/phase-gate.md`

- [ ] **Step 1: Replace grill row in phase transition table**

Old (exact):
```
| grill (spec AND backlog) | `001-grill` task complete + PROGRESS grill col ✅/⏭️ | `<run-dir>/items/<id>-grill.md` exists with `^Verdict: PASS`; spec refinement commit exists |
```

New:
```
| grill (backlog only in autonomous runs) | `001-grill` task complete + PROGRESS grill col ✅/⏭️ | backlog: `<run-dir>/items/<id>-grill.md` exists with `^Verdict: PASS`. Spec/plan modes: PROGRESS shows ⏭️ and grill.md is absent (both OK). |
```

- [ ] **Step 2: Replace absence-OK gate paragraph for grill**

Old (exact):
```
- **`items/<id>-grill.md` absence is OK iff** PROGRESS.md shows `⏭️ user-authored input` in the grill column. This applies in **plan-mode only** (decision #4 in [grill.md](grill.md)) — the user supplied a verbatim plan and grill is skipped. In spec mode and backlog mode the grill artifact MUST exist with `^Verdict: PASS`.
```

New:
```
- **`items/<id>-grill.md` absence is OK iff** PROGRESS.md shows `⏭️` in the grill column. This applies in **plan mode AND spec mode** in autonomous runs — both pre-complete grill ⏭️ (decisions #1 and #4 in [grill.md](grill.md)). In backlog mode the grill artifact MUST exist with `^Verdict: PASS`; absence is a gate error.
```

- [ ] **Step 3: Verify old absence-OK text gone**

```bash
grep -c "plan-mode only.*decision #4" /Users/snow/.claude/skills/autodev/references/phase-gate.md
```

Expected: `0`

- [ ] **Step 4: Replace hard-prohibition code block grill condition**

Old (exact):
```
# Cases 2 and 3 (spec + backlog modes):
if [ "<mode>" = "spec" ] || [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md    && grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

New:
```
# Case 3 (backlog mode only — grill pre-completed ⏭️ in spec and plan modes):
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md    && grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

- [ ] **Step 5: Verify old condition gone**

```bash
grep -c '"spec" ] || \[ "<mode>" = "backlog"' /Users/snow/.claude/skills/autodev/references/phase-gate.md
```

Expected: `0`

---

## Task 5: `references/merge.md` — grill block comment + condition

**Files:**
- Modify: `references/merge.md`

- [ ] **Step 1: Replace grill block comment + condition**

Old (exact — these lines are bare inside a fenced code block in merge.md, no leading tabs):
```
# Grill verdict (spec and backlog modes — skipped in plan mode only)
if [ "<mode>" = "spec" ] || [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

New:
```
# Grill verdict (backlog mode only — pre-completed ⏭️ in spec and plan modes)
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md
  grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi
```

- [ ] **Step 2: Replace prose description of the grill check**

Old (exact):
```
Both MUST succeed. Missing grill verdict (in spec or backlog mode) → loop back to [grill.md](grill.md). In plan mode, `<id>-grill.md` is expected to be absent (⏭️ pre-skipped). Missing or FAIL drift verdict → loop back to [drift-check.md](drift-check.md) and then [triage-fix.md](triage-fix.md). "The spec looked clear" and "the impl matched my read of the plan" are not verdicts.
```

New:
```
Both MUST succeed. Missing grill verdict (in backlog mode) → loop back to [grill.md](grill.md). In spec and plan modes, `<id>-grill.md` is expected to be absent (⏭️ pre-completed — absence is OK). Missing or FAIL drift verdict → loop back to [drift-check.md](drift-check.md) and then [triage-fix.md](triage-fix.md). "The spec looked clear" and "the impl matched my read of the plan" are not verdicts.
```

- [ ] **Step 3: Verify old condition gone**

```bash
grep -c '"spec" ] || \[ "<mode>" = "backlog"' /Users/snow/.claude/skills/autodev/references/merge.md
```

Expected: `0`

```bash
grep -c "Missing grill verdict (in spec or backlog" /Users/snow/.claude/skills/autodev/references/merge.md
```

Expected: `0`

---

## Task 6: `references/red-flags.md` — narrow 2 existing rows + 1 new row

**Files:**
- Modify: `references/red-flags.md`

- [ ] **Step 1: Narrow "Spec looks clean — skip grill" row**

Old (exact):
```
| "Spec looks clean — skip grill" | grill catches drift you can't see — domain terms that conflict, decisions that already have ADRs, scenarios the spec didn't enumerate. Dispatch. See [grill.md](grill.md). |
```

New:
```
| "Spec looks clean — skip grill **(in backlog mode)**" | In **backlog mode**: grill catches drift you can't see — domain terms that conflict, decisions that already have ADRs, scenarios the spec didn't enumerate. Dispatch. In spec and plan modes, grill is ⏭️ pre-completed — orchestrator must not invoke it. See [grill.md](grill.md). |
```

- [ ] **Step 2: Narrow "No CONTEXT.md exists, skip grill" row**

Old (exact):
```
| "No `CONTEXT.md` exists, skip grill" | `grill-with-docs` creates `CONTEXT.md` lazily when the first term is resolved. Missing prior docs is the *strongest* reason to grill, not a license to skip. |
```

New:
```
| "No `CONTEXT.md` exists, skip grill **(in backlog mode)**" | In **backlog mode**: `grill-with-docs` creates `CONTEXT.md` lazily — missing prior docs is the strongest reason to grill, not a license to skip. In spec/plan modes grill is ⏭️ pre-completed regardless of CONTEXT.md state. |
```

- [ ] **Step 3: Add new row after the "No CONTEXT.md" row**

Find:
```
| "Auto-accept is just rubber-stamping" | No — the skill's recommended answer is grounded in codebase exploration the subagent already did. Auto-accept replaces "user confirms" with "skill commits to its own analysis." |
```

Replace with:
```
| "Auto-accept is just rubber-stamping" | No — the skill's recommended answer is grounded in codebase exploration the subagent already did. Auto-accept replaces "user confirms" with "skill commits to its own analysis." |
| "The spec looks under-grilled — I'll auto-invoke grill in spec mode to be safe" | **NO.** In autonomous spec-mode runs, grill is pre-completed ⏭️. The orchestrator cannot make this judgment call on a user-authored spec. Autonomously re-grilling silently rewrites user intent without a human in the loop. Only the user can invoke grill, and only explicitly in interactive mode. |
```

- [ ] **Step 4: Verify all three changes present**

```bash
grep -c "in backlog mode" /Users/snow/.claude/skills/autodev/references/red-flags.md
```

Expected: `2` (one per narrowed row)

```bash
grep -c "auto-invoke grill in spec mode" /Users/snow/.claude/skills/autodev/references/red-flags.md
```

Expected: `1`

---

## Task 7: `references/cost-budget.md` — spec mode cost + doc-sync note + scale estimate

**Files:**
- Modify: `references/cost-budget.md`

- [ ] **Step 1: Replace spec mode cost line**

Old (exact):
```
- **spec mode**: skips the spec subagent (brainstorming, saves 1 Opus dispatch); **grill still runs** (plan decision #1). Keeps grill (Opus), plan (Opus), and all Sonnet dispatches. ~6+ direct dispatches (2 Opus + 4+ Sonnet).
```

New:
```
- **spec mode**: skips the spec subagent (brainstorming) AND grill (both ⏭️ pre-completed in autonomous runs). Keeps plan (Opus) and all Sonnet dispatches. ~5+ direct dispatches (1 Opus + 4+ Sonnet). Add 1 Opus if user explicitly invokes grill in interactive mode.
```

- [ ] **Step 2: Replace doc-sync note**

Old (exact):
```
typically a no-op in plan mode since grill was skipped, and lightweight in spec mode since grill produced inline CONTEXT/ADR commits
```

New:
```
typically a no-op in plan mode since grill was skipped; also lightweight in spec mode now that grill is ⏭️ — Phase 3 doc-sync catches any CONTEXT.md / ADR gaps
```

- [ ] **Step 3: Replace scale estimate spec mode line**

Old (exact):
```
- 1-item spec mode run: ~6-8 direct dispatches + ~70-110K orchestrator tokens
```

New:
```
- 1-item spec mode run: ~5-7 direct dispatches + ~60-100K orchestrator tokens
```

- [ ] **Step 4: Verify old text gone**

```bash
grep -c "grill still runs.*plan decision #1" /Users/snow/.claude/skills/autodev/references/cost-budget.md
```

Expected: `0`

```bash
grep -c "lightweight in spec mode since grill produced" /Users/snow/.claude/skills/autodev/references/cost-budget.md
```

Expected: `0`

---

## Task 8: `SKILL.md` — mode index + contract + required skills + task graph + state machine + Phase 2 loop

**Files:**
- Modify: `SKILL.md`

- [ ] **Step 1: Replace mode index table spec entry-point column**

Old (exact):
```
| **spec** | [references/mode-spec.md](references/mode-spec.md) | `grill` via Opus `grill-with-docs` (spec pre-completed ⏭️) |
```

New:
```
| **spec** | [references/mode-spec.md](references/mode-spec.md) | `plan` via Opus `superpowers:writing-plans` (spec + grill pre-completed ⏭️) |
```

- [ ] **Step 2: Replace contract bullet grill modes**

Old (exact):
```
- Every IN-scope item gets spec → grill (spec & backlog modes) → plan → impl → drift → ship PR → [(qa ⊕ verify) ‖ pr-review] → fix loop → merge (modes scoped per the table above)
```

New:
```
- Every IN-scope item gets spec → grill (backlog mode only; optional/interactive in spec/plan — orchestrator never auto-invokes) → plan → impl → drift → ship PR → [(qa ⊕ verify) ‖ pr-review] → fix loop → merge (modes scoped per the table above)
```

- [ ] **Step 3: Replace required skills table grill row**

Old (exact):
```
| Per-item **grill** | `grill-with-docs` (auto-accept override) | skipped in **plan** mode only (5-line stub too thin to grill productively); runs in spec and backlog modes | [references/grill.md](references/grill.md) |
```

New:
```
| Per-item **grill** | `grill-with-docs` (auto-accept override) | skipped in **spec** and **plan** modes (pre-completed ⏭️ in autonomous runs); runs in **backlog** mode automatically; may run in spec/plan when user explicitly requests in interactive mode — **orchestrator MUST NOT auto-invoke** | [references/grill.md](references/grill.md) |
```

- [ ] **Step 4: Replace per-phase task graph grill row**

Old (exact):
```
| `<id>-grill` | `<id>-spec` | Spec hardening + doc sync (skipped task in plan mode only; runs in spec + backlog modes) |
```

New:
```
| `<id>-grill` | `<id>-spec` | Spec hardening + doc sync (backlog mode only — auto-run; pre-completed ⏭️ in spec and plan modes) |
```

- [ ] **Step 5: Replace state machine grill step line**

Old (exact):
```
                                               ├─ grill step (spec and backlog modes — skipped in plan mode):
```

New:
```
                                               ├─ grill step (backlog mode only — pre-completed ⏭️ in spec and plan modes):
```

- [ ] **Step 6: Replace Phase 2 loop step 2**

Old (exact):
```
2. [references/grill.md](references/grill.md) — invoke `grill-with-docs` in auto-accept mode **unless** mode is plan; refines spec + syncs CONTEXT.md/ADRs (runs in spec AND backlog modes)
```

New:
```
2. [references/grill.md](references/grill.md) — invoke `grill-with-docs` in auto-accept mode **only in backlog mode**; pre-completed ⏭️ in spec and plan modes. Do NOT auto-invoke in spec or plan mode even if the spec looks under-grilled.
```

- [ ] **Step 7: Replace "Docs stay current" quality goal bullet**

Old (exact):
```
  3. **Docs stay current** — per-item grill writes `CONTEXT.md`/ADRs inline; run-level doc-sync gate refuses close-out if docs lag the code
```

New:
```
  3. **Docs stay current** — per-item grill writes `CONTEXT.md`/ADRs inline (backlog mode); Phase 3 doc-sync catches any gaps in spec/plan modes; run-level doc-sync gate refuses close-out if docs lag the code
```

- [ ] **Step 7b: Verify old text gone**

```bash
grep -c "per-item grill writes.*inline;" /Users/snow/.claude/skills/autodev/SKILL.md
```

Expected: `0`

- [ ] **Step 8: Replace Phase 3 audit grill note**

Old (exact):
```
[references/final-validation.md](references/final-validation.md) — workflow-completeness audit (every IN-scope item has the required per-item verdict files: drift + ship + qa|verify + review + pr-review, plus grill in spec/backlog modes), then cross-cutting build/tests, [references/doc-sync.md](references/doc-sync.md), run-level [references/verify.md](references/verify.md) smoke-test, web/docs diff vs base, close-out. Scales to N: full cross-item analysis for backlog mode; build/test sanity check for single-task modes.
```

New:
```
[references/final-validation.md](references/final-validation.md) — workflow-completeness audit (every IN-scope item has the required per-item verdict files: drift + ship + qa|verify + review + pr-review, plus grill in backlog mode only; spec/plan modes: grill absence OK when PROGRESS shows ⏭️), then cross-cutting build/tests, [references/doc-sync.md](references/doc-sync.md), run-level [references/verify.md](references/verify.md) smoke-test, web/docs diff vs base, close-out. Scales to N: full cross-item analysis for backlog mode; build/test sanity check for single-task modes.
```

- [ ] **Step 9: Final verification sweep — no stale "spec and backlog" grill references**

```bash
grep -n "spec.*backlog.*grill\|grill.*spec.*backlog\|grill.*spec mode\|spec mode.*grill.*run\|spec AND backlog" \
  /Users/snow/.claude/skills/autodev/SKILL.md \
  /Users/snow/.claude/skills/autodev/references/grill.md \
  /Users/snow/.claude/skills/autodev/references/mode-spec.md \
  /Users/snow/.claude/skills/autodev/references/decompose.md \
  /Users/snow/.claude/skills/autodev/references/phase-gate.md \
  /Users/snow/.claude/skills/autodev/references/merge.md \
  /Users/snow/.claude/skills/autodev/references/red-flags.md \
  /Users/snow/.claude/skills/autodev/references/cost-budget.md
```

Expected: zero lines (or only lines in `PLAN-mode-completion.md` / design doc / workflow.html which are exempt).

---

## Task 9: Final cross-file consistency check

**Files:** all 8 modified files (read-only verification)

- [ ] **Step 1: Confirm entry point in every mode-index location**

```bash
grep -n "entry point\|entry doc\|starts at\|ENTRY\|entry contract" \
  /Users/snow/.claude/skills/autodev/SKILL.md \
  /Users/snow/.claude/skills/autodev/references/mode-spec.md
```

All spec-mode entry references must say `plan` (not `grill`).

- [ ] **Step 2: Confirm absence-OK gate covers spec + plan modes**

```bash
grep -A3 "absence is OK iff" /Users/snow/.claude/skills/autodev/references/phase-gate.md
```

Must show "plan mode AND spec mode".

- [ ] **Step 3: Confirm grill condition in merge.md and phase-gate.md is backlog-only**

```bash
grep -A2 'mode.*backlog' \
  /Users/snow/.claude/skills/autodev/references/merge.md \
  /Users/snow/.claude/skills/autodev/references/phase-gate.md | grep -v "^--$"
```

Both blocks must have `backlog` only — no `spec`.

- [ ] **Step 4: Confirm cost-budget.md no longer says grill runs in spec mode**

```bash
grep "spec mode" /Users/snow/.claude/skills/autodev/references/cost-budget.md
```

Must not contain "grill" adjacent to "spec mode" in a "runs" context.

- [ ] **Step 5: Confirm new red flag row present in red-flags.md**

```bash
grep -c "auto-invoke grill in spec mode" /Users/snow/.claude/skills/autodev/references/red-flags.md
```

Expected: `1`
