# PLAN: Auto-Route — model routing table for autodev

- **Status:** DRAFT — awaiting approval (do not implement)
- **Date:** 2026-07-10
- **Source input:** `snow-knowledge-database/claude/how-i-make-opus-think-like-fable-5-easy-steps_XTBWVVcF3Pk.md` (Nate Herk video summary)
- **Scope:** `~/.claude/skills/autodev/` (SKILL.md + references)

---

## 1. Verdict first: switch to auto-route, or keep as-is?

**Recommendation: HYBRID — do not switch to a full scored auto-router. Adopt a bounded, rule-based routing layer in backlog mode only; keep everything else exactly as it is.**

| Question | Answer |
|---|---|
| Adopt the video's scored routing table (cost/intelligence/taste per task)? | **No.** Free-form scoring gives the orchestrator discretion to downgrade quality gates — a brand-new rationalization surface, which is exactly what `red-flags.md`/`phase-gate.md` exist to eliminate. Scores are subjective, unverifiable, and non-resumable. |
| Adopt rule-based auto-routing for authoring of small backlog items? | **Yes.** This is where the money is: cost-budget.md already states "the 3 Opus dispatches dominate per-item token cost", and the manual `Sonnet override:` at N≥5 is a proto-version of this rule. Generalizing it with objective triggers is systematic, auditable, and reversible. |
| Add a Haiku tier? | **Yes, narrowly.** Only for enumerated mechanical, non-gate dispatches (dependency scan in v1). Never for verifier/gate dispatches. |
| Route effort levels per dispatch? | **Defer.** The Agent tool has no `effort` parameter — effort is only pinnable via custom agent-type definitions (`.claude/agents/*.md` frontmatter), which adds an install dependency the skill doesn't have today. Phase 2 if the v1 routing proves out. |
| Change anything in spec / plan (single-item) modes? | **No.** Spec mode has 1 Opus dispatch, plan mode has 0. There is nothing meaningful to route; added rules = added complexity for ~0% savings. |
| Add a Fable tier to the table? | **No.** The orchestrator already inherits the session default ("no override" rule) — running autodev under Fable 5 as orchestrator requires zero skill changes and already implements the video's "strong orchestrator, cheap workers" shape. |

### Why not full auto-route (the honest math)

Official pricing (claude-api skill, cached 2026-06-24, per MTok in/out):

| Model | Input | Output | vs Sonnet |
|---|---|---|---|
| Fable 5 | $10 | $50 | 3.3× |
| Opus 4.8 | $5 | $25 | 1.67× |
| Sonnet 5 | $3 / $2 intro | $15 / $10 intro | 1× |
| Haiku 4.5 | $1 | $5 | 0.33× |

- Backlog item ≈ 3 Opus (spec/grill/plan) + 4+ Sonnet dispatches. Moving spec+plan of *small* items to Sonnet cuts those two dispatches ~40% each (~60% under Sonnet intro pricing) → roughly **20–35% per-item savings on S-class items**, 0% on M/L items. This is the entire realistic prize.
- Haiku on the dependency scan is one dispatch per *run* → ~1–2% of run cost. Worth doing because risk ≈ 0, not because it's big.
- Downgrading any verifier (drift/qa/verify/pr-review/fix) to Haiku risks a false PASS. One escaped bug or one extra fix round costs more than every Haiku swap saves. The video itself agrees: reserve strength for judgment and inspection; delegate only narrow execution.
- The video's "Fable-mode 5 gates" (scoping / evidence / attacking / verifying / reporting) are **already structurally encoded** in autodev: intake+spec+grill = scoping; phase-gate + evidence-cited verdict files = evidence; grill + adversarial QA check = attacking; drift/qa/verify + verification-before-completion = verifying; calibrated verdicts + notes/quizzes/unknowns ledger = reporting. **No gate work needed** — the only genuine gap vs the video is the routing table + cheap-scout tier + effort knob.

---

## 2. Design: the routing contract (v1)

### 2.1 Principles

1. **Deterministic rules on observable facts** — never model judgment ("this feels simple"). Routing is computed once, from written item properties.
2. **Locked at decompose, on disk, never re-routed mid-run** — mirrors the `Project type:` precedent (intake.md: "Once at intake; never re-detected mid-run").
3. **Hard floors that no rule can cross:**
   - Grill: **always Opus** (doc-sync chain depends on it — existing rule, unchanged).
   - Every verifier/gate dispatch (impl, drift, qa, verify, review-fallback, pr-review, fix, run-doc-sync, run-final-verify): **never below Sonnet**.
   - Haiku: **only** dispatches explicitly enumerated in routing.md (v1: dependency scan).
4. **Every `Agent(...)` call still declares `model=` explicitly** — the existing hard rule is unchanged; routing only changes *which* value gets declared.

### 2.2 Item complexity classing (backlog mode, at decompose)

Each IN item gets a class written into its MASTER-SPEC.md row:

| Class | Criteria (ALL must hold for S) | Authoring route |
|---|---|---|
| **S** | est. ≤2 files touched; no new module/public API/schema; no security/perf/migration keywords in the item text; no other item depends on it (per dependency scan) | spec+plan → **Sonnet**; grill → Opus |
| **M/L** | anything else | spec+plan → **Opus**; grill → Opus (today's behavior) |

Classing inputs are all on disk already (item row text + dependency-scan output), so it is resumable and auditable. When in doubt (criteria not decidable from the row), class M — downgrade only on positive evidence.

### 2.3 Routing block in MASTER-PLAN.md

```
Routing: auto            # or "static" — user veto restores today's behavior exactly
Item classes: 001=S, 002=M, 003=S
Routing floors: grill=opus; gates>=sonnet; haiku={dependency-scan}
```

Intake/decompose surfaces one line in the first response ("Routing: 2 of 3 items classed S → Sonnet authoring; say 'all-Opus' to keep everything on Opus") — same silent-veto pattern as mode detection. This replaces the current N≥5 `AskUserQuestion`-adjacent `Sonnet override:` offer with something that works at any N and doesn't burn the question cap.

### 2.4 Escalation rule (quality backstop, deterministic)

If **two** S-class items in one run each require ≥2 fix rounds OR get a drift FAIL, all *remaining* S items promote to M (Opus authoring) and PROGRESS.md records `Routing escalated: <reason>`. Forward-only — never re-does completed work, never blocks the loop. This bounds the worst case of Sonnet-authored specs/plans cascading defects.

### 2.5 Explicitly rejected (record so we don't re-litigate)

- Scored cost/intelligence/taste table → rationalization surface, unverifiable.
- Haiku for drift/doc-sync/any verdict producer → gates are the product; false PASS costs more than the savings.
- Mid-run per-dispatch re-routing → breaks resumability and the lock precedent.
- Effort routing v1 → harness constraint (no `effort=` on Agent tool). Phase 2 option: define `autodev-scout` / `autodev-author` agent types with pinned model+effort frontmatter.

---

## 3. File-by-file change list

| # | File | Change |
|---|---|---|
| 1 | **NEW** `references/routing.md` | The routing table (tiers + pricing), classing rules (§2.2), MASTER-PLAN block format (§2.3), escalation rule (§2.4), hard floors, lock semantics, `all-Opus` veto handling |
| 2 | `SKILL.md` → "Model selection (subagent contract)" | Table becomes *defaults*; add pointer to routing.md; add the two floors (grill=Opus, gates≥Sonnet) as index-level hard rules; keep "omitting `model=` is a bug" verbatim |
| 3 | `references/mode-backlog.md` | Replace the N≥5 `Sonnet override:` offer with auto-classing + surfaced veto line; dependency-scan dispatch pins `model="haiku"`; add escalation rule reference |
| 4 | `references/subagent-prompts.md` | Model-assignment table: spec/plan rows become "per routing.md class"; dependency-scan template → `model="haiku"`; all other rows unchanged |
| 5 | `references/decompose.md` | MASTER-SPEC item rows gain a `Class:` column; MASTER-PLAN gains the Routing block |
| 6 | `references/cost-budget.md` | Add the pricing table; restate per-item estimates per class; adjust the N≥5 warning (auto-routing shrinks the warning threshold's purpose — warning stays, override offer goes) |
| 7 | `references/red-flags.md` | Two new rows: "this gate looks mechanical, Haiku can verify it" → NO (floors); "this item turned out simple, I'll downgrade mid-run" → NO (locked at decompose) |
| 8 | `references/resumability.md` | One line: Routing block in MASTER-PLAN.md is the routing source of truth on resume |

No changes to: intake.md (mode detection untouched), grill.md, implement.md, drift-check.md, ship.md, qa.md, verify.md, pr-review.md, triage-fix.md, merge.md, phase-gate.md, mode-spec.md, mode-plan.md.

---

## 4. Validation & rollback

1. **Consistency pass** — after edits, a subagent reads all touched files + merge.md/phase-gate.md and confirms no contradiction (e.g. merge gate never references model tiers, so floors can't be bypassed via merge).
2. **Canary** — next real backlog run (≥3 items, at least one S): compare S-item fix-round counts and drift verdicts against the run history; check PROGRESS records the Routing block and any escalation.
3. **Rollback** — `Routing: static` in MASTER-PLAN.md (or user saying "all-Opus") reproduces today's behavior byte-for-byte; the routing.md file is additive.

---

## 5. Open decision points (answer before implementation)

| # | Decision | Recommendation |
|---|---|---|
| D1 | S-class Sonnet authoring: default ON with surfaced veto, or opt-in per run? | **ON + veto line** (matches mode-detection's silent-veto pattern; opt-in would just recreate today's rarely-used N≥5 offer) |
| D2 | Include the escalation rule (§2.4)? | **Yes** — it's the quality backstop that makes D1=ON defensible |
| D3 | Haiku scope: dependency scan only, or also run-level doc-sync? | **Dependency scan only** — doc-sync is a gate (produces a Verdict file) |
| D4 | Effort routing via custom agent types | **Defer to phase 2**, revisit after one measured backlog run on v1 |

## 6. Data needed from user

- **Cost table: yes, please share it.** The plan's structure doesn't depend on it, but it calibrates two things: (a) the savings estimates in cost-budget.md if your observed per-dispatch token counts differ from my assumptions, and (b) whether your billing reality is API dollars or subscription quota — if quota, the optimization target is rate-limit headroom, not dollars, which slightly strengthens the case for D1=ON.
- Any observed quality data on Sonnet-authored specs/plans (from past `Sonnet override:` runs), if it exists — would calibrate the S-class criteria and the escalation threshold.
