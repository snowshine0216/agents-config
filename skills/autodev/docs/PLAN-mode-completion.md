# Autodev Enhancement Plan — Mode Completion (case 1 + case 3)

Status: **draft, awaiting approval to apply**
Owner: snow
Date: 2026-05-22
Companion to: [PLAN-quality-gates.md](PLAN-quality-gates.md) (case 2 — spec mode)

## Why this plan exists

PLAN-quality-gates.md is the plan-of-record for **case 2 (spec mode)**. The original draft proposed a 4-verifier parallel fan-out and auto-ran grill in spec mode; this companion plan supersedes both of those decisions:

- **Grill is optional in case 2.** The user has already grilled their own spec. In autonomous runs grill is pre-completed `⏭️`; it is only invoked in interactive mode when the user explicitly requests it. **Case 2's entry phase is `plan`, not `grill`.** Doc-sync in Phase 3 closes any CONTEXT.md / ADR gaps left by a skipped grill.
- **Post-ship verifiers are `(qa ⊕ verify) ‖ pr-review`, not 4 parallel.** QA is web-only; verify is non-web-only; the project type is detected once at intake and exactly one of them runs per item. PR-review runs alongside in parallel. Review is **captured inline by `/ship`** — no separate dispatch.
- **Drift uses no skill** — pure in-prompt logic inside a Sonnet subagent.
- **No gstack-* fallbacks** — primary path is `/ship` and `/qa`; only fallbacks are `gh pr create` and the web/non-web substitution between qa and verify.

The two operational deltas this plan locks:

- **Case 1 (plan mode)** has an explicit entry contract: the loop starts at `superpowers:subagent-driven-development` and never re-derives spec/grill/plan content.
- **Case 3 (backlog mode)** has an explicit recursion contract: after `decompose`, each IN-scope item runs the full per-item pipeline (spec → grill → plan → … → merge), plus two run-level gates at end of Phase 2.

These deltas and the corrections above are not yet in the references/ files. This plan documents them and lists the file edits to apply.

## Confirmed decisions

| # | Decision | Locked answer |
|---|----------|---------------|
| 1 | **Case 2 entry phase** | **`plan`.** User has already grilled their own spec. Grill is pre-completed `⏭️` in all autonomous runs. In interactive mode only, the user may explicitly request grill — but the orchestrator **never auto-invokes it**. Doc-sync in Phase 3 covers any CONTEXT.md / ADR gaps if grill was skipped. |
| 2 | Case 1 entry point | The loop's first dispatch is **`impl`** via `superpowers:subagent-driven-development`. `spec`, `grill`, `plan` tasks are created but marked `completed` instantly with `⏭️ user-provided` / `⏭️ user-authored input` notes — they exist for graph integrity, not for work. |
| 3 | Case 1 quality gates | Every gate downstream of impl runs unchanged: `drift → ship → [(qa ⊕ verify) ‖ pr-review] → fix → merge`. |
| 4 | Case 1 grill | **Always skipped.** The user authored both the spec stub and the plan; re-grilling fully user-authored content is rejected. The skipped task records `⏭️ user-authored input`. |
| 5 | Case 3 per-item workflow | After `decompose`, each IN-scope item runs the full pipeline: spec → grill → plan → branch → impl → drift → ship → post-ship fan-out → fix → merge. No item-level shortcuts. |
| 6 | Case 3 run-level gates | Run-level [doc-sync](../references/doc-sync.md) + final `/verify` smoke test run **once at end of Phase 2**, not per item. |
| 7 | Case 3 cross-item ordering | Items run **sequentially in priority order** (smallest/lowest-risk first). Parallel item execution is out of scope — requires multi-worktree isolation the current skill doesn't model. |
| 8 | Plan-mode spec stub | The 5-line `items/001-spec.md` stub (Goal / Acceptance / Constraints, marked `(inferred from plan)`) is authoritative for QA / verify acceptance-criteria walkthroughs. The plan's verification points must be copied into the stub's `Acceptance criteria:` line before committing. |
| 9 | **Drift check skill** | **No skill invoked.** Pure in-prompt logic inside a Sonnet subagent: read `items/<id>-plan.md`, run `git diff <branch>...HEAD`, classify each plan step (present/missing/divergent) and each unexplained hunk (incidental/scope-creep). Dispatch template lives in [subagent-prompts.md](../references/subagent-prompts.md) → "Drift check". |
| 10 | **QA ⊕ verify (OR, not AND)** | The two post-ship behavioral verifiers are **mutually exclusive**. Web projects run `/qa` (browser-driven adversarial + acceptance walkthrough); non-web projects run `/verify` (CLI / server / library entry-point smoke). Project's web-vs-non-web classification is detected once at intake and recorded in `MASTER-PLAN.md`. Exactly one of `items/<id>-qa.md` / `items/<id>-verify.md` is produced per item, never both. |
| 11 | **Review captured by ship** | `/ship` does three things in one invocation: open the PR, update docs (CHANGELOG, TODO, README as relevant), and run its built-in steps 8+9 review. The orchestrator captures `/ship`'s review output directly into `items/<id>-review.md`. **No separate review subagent dispatch.** |
| 12 | **pr-review remains separate** | `/code-review` runs as a **distinct downstream phase** against the open PR, posts a gh comment, and is parsed back into `items/<id>-pr-review.md`. It is the PR-thread review (different surface and timing from the in-flow review). |
| 13 | **No gstack-* fallbacks** | The "gstack-ship override" and "gstack-qa override" paths are removed. Primary tool is `/ship` and `/qa`; only remaining fallback is `gh pr create` if `/ship` is unavailable, and the web/non-web `/qa` ⊕ `/verify` substitution. |
| 14 | Backlog-mode degenerate cases | If decompose yields N=1 (only one IN-scope item after OUT signals), the run proceeds as case 2 with one IN row. PROGRESS.md still has all columns; SKIPPED.md records the OUT items. |

## Mode deltas — at a glance

The table below describes what runs in each mode. **Cases 1 / 2 / 3 differ only in which authoring phases dispatch; the post-ship gates run identically in all three.**

| Phase | Case 1 (plan) | Case 2 (spec) | Case 3 (backlog) |
|-------|---------------|---------------|------------------|
| Phase 0 — intake | mode detection: `plan` (paths + commands) | mode detection: `spec` (Goals / Acceptance / Constraints) | mode detection: `backlog` (≥2 items) + OUT-classification |
| Phase 1 — decompose | degenerate: 1 IN row, verbatim plan copy, synthesized spec stub | degenerate: 1 IN row, verbatim spec copy | full: N IN rows, M OUT rows, MASTER-SPEC.md contract |
| Phase 2 · spec | ⏭️ pre-completed (stub on disk) | ⏭️ pre-completed (user spec on disk) | Opus `superpowers:brainstorming` → `items/<id>-spec.md` |
| Phase 2 · grill | ⏭️ pre-completed (user-authored input) | ⏭️ optional (interactive mode only — never auto-invoked) | Opus `grill-with-docs` (auto-accept) → CONTEXT.md + ADRs + refined spec |
| Phase 2 · plan | ⏭️ pre-completed (user plan on disk) | **Opus `superpowers:writing-plans`** ★ entry | Opus `superpowers:writing-plans` |
| Phase 2 · branch | git switch -c | git switch -c | git switch -c |
| Phase 2 · impl | **Sonnet `subagent-driven-development`** ★ entry | Sonnet `subagent-driven-development` | Sonnet `subagent-driven-development` |
| Phase 2 · drift | Sonnet in-prompt (no skill) | Sonnet in-prompt (no skill) | Sonnet in-prompt (no skill) |
| Phase 2 · ship | `/ship` — PR + docs (CHANGELOG/TODO) + steps 8+9 review captured | same | same |
| Phase 2 · post-ship | `(qa ⊕ verify) ‖ pr-review` (web→qa / non-web→verify) | same | same |
| Phase 2 · fix→merge | identical exit contract | identical | identical |
| Phase 3 — final | build/test sanity check + run-level doc-sync (often no-op) + final `/verify` | same shape (1 IN row) | full cross-item analysis: build/tests + doc-sync + final `/verify` + close-out |

The key invariant: **post-ship quality gates run identically across all three cases.** The differences live entirely in the authoring phases.

## Case 1 — plan mode loop

```
[intake: detect plan mode + web/non-web]
        │
        ▼
[decompose: degenerate]   ── write items/001-spec.md (5-line stub)
        │                    write items/001-plan.md (verbatim copy)
        │                    PROGRESS row: spec ⏭️, grill ⏭️, plan ⏭️
        ▼
[task graph created]      ── 001-spec & 001-grill & 001-plan completed ⏭️
        │                    001-branch starts unblocked
        ▼
[branch] ─► [impl] ─► [drift] ─► [ship: PR + docs + inline review]
                                   │
                                   ▼
                  ┌────────────────────────────────┐
                  │  qa  ⊕  verify  ‖  pr-review   │
                  │  (web)  (non-web)  (/code-review) │
                  └──────────────┬─────────────────┘
                                 ▼
                         triage-fix loop
                                 │
              (3 post-ship verdicts PASS / PASS-WITH-NITS)
                                 ▼
                              merge
                                 │
                                 ▼
            [Phase 3: build/test + doc-sync + final /verify]
```

**Loop exit contract** — three post-ship verdicts must say PASS / PASS-WITH-NITS:
- exactly ONE of `items/001-qa.md` (web) or `items/001-verify.md` (non-web)
- `items/001-review.md` (captured inline by `/ship`)
- `items/001-pr-review.md` (`/code-review` on open PR)

Plus `items/001-drift.md` and `items/001-ship.md`. The `001-spec.md` and `001-plan.md` files exist from Phase 1; `001-grill.md` does NOT exist (pre-skipped). The merge gate checks: `^Verdict: PASS|PASS-WITH-NITS` on each of `{drift, ship, (qa|verify), review, pr-review}`, plus `spec.md` + `plan.md` presence.

## Case 3 — backlog mode loop

```
[intake: detect backlog mode, scan OUT signals]
        │
        ▼
[decompose: N IN rows, M OUT rows]
        │   write MASTER-SPEC.md (IN/OUT classification)
        │   write MASTER-PLAN.md (mode, PR shape, skill skips)
        │   write PROGRESS.md (N rows × 13 columns)
        │   write SKIPPED.md (M rows with rationale)
        ▼
[for each IN-scope item in priority order (smallest first)]:
        │
        │   ┌──────────────────────────────────────────────────────┐
        │   │  PER-ITEM PIPELINE                                   │
        │   │                                                      │
        │   │  spec (Opus) → grill (Opus, auto-accept)             │
        │   │       → plan (Opus) → branch → impl (Sonnet)         │
        │   │       → drift (Sonnet, no skill) → ship (/ship)      │
        │   │       → [(qa ⊕ verify) ‖ pr-review] (Sonnet)         │
        │   │       → fix (Sonnet) → merge                         │
        │   │                                                      │
        │   │  produces 6 verdict files + 2 presence-only:         │
        │   │    verdict: grill, drift, ship, review               │
        │   │      + (qa | verify) + pr-review                     │
        │   │    presence-only: spec.md, plan.md                   │
        │   └──────────────────────────────────────────────────────┘
        │
        ▼  (next item)
        ...
        ▼
[Phase 3 — run-level]
        │   • workflow-completeness audit (every IN row has 7 verdict files)
        │   • cross-cutting build/tests on the feature branch
        │   • run-level doc-sync (git diff <base>...HEAD on CONTEXT.md, docs/adr/**, README.md)
        │   • final /verify smoke on the integrated feature branch
        │   • close-out: leave feature branch / rollup PR open for user landing
```

**Per-item exit contract** — identical across all 3 cases: the three post-ship verdicts ((qa|verify), review, pr-review) all PASS or PASS-WITH-NITS, plus drift + ship verdicts PASS.

**Run-level exit contract** — the run is "done" only when:
1. Every IN row has its 6 verdict files (grill, drift, ship, (qa|verify), review, pr-review) + 2 presence-only files (spec.md, plan.md).
2. Run-level doc-sync verdict says PASS (or all `CONTEXT.md`/`docs/adr/**`/README changes already happened inline via the per-item grill commits).
3. Final `/verify` smoke verdict says PASS or `No entry point — verification deferred to consumers.`

## Per-mode task graph (concrete)

### Case 1 (plan mode) task graph

Project type detected at intake decides whether the post-ship verifier task is named `001-qa` (web) or `001-verify` (non-web) — exactly one is created.

```
TaskCreate(subject="001-spec",      ...)     # immediately completed ⏭️
TaskCreate(subject="001-grill",     ...)     # immediately completed ⏭️
TaskCreate(subject="001-plan",      ...)     # immediately completed ⏭️
TaskCreate(subject="001-branch",    ...) ; addBlockedBy=["001-plan"]
TaskCreate(subject="001-impl",      ...) ; addBlockedBy=["001-branch"]
TaskCreate(subject="001-drift",     ...) ; addBlockedBy=["001-impl"]
TaskCreate(subject="001-ship",      ...) ; addBlockedBy=["001-drift"]   # ship also produces review verdict inline
TaskCreate(subject="001-qa|verify", ...) ; addBlockedBy=["001-ship"]    # exactly ONE of qa | verify, never both
TaskCreate(subject="001-pr-review", ...) ; addBlockedBy=["001-ship"]
TaskCreate(subject="001-fix",       ...) ; addBlockedBy=["001-qa|verify","001-pr-review"]
TaskCreate(subject="001-merge",     ...) ; addBlockedBy=["001-drift","001-ship","001-qa|verify","001-pr-review","001-fix"]
```

The first three tasks are created **only so the graph stays uniform** with case 2 and case 3 — fresh-session resume code can detect their `completed` status with `⏭️` notes and skip them. Removing them from case 1's graph would make resumability code branch on mode, which we don't want.

**No separate `001-review` task** — the review verdict is a side-effect of `001-ship` (captured inline). If ship's review surfaces blockers, ship's own task fails and `001-fix` consumes it as a `review` finding.

### Case 3 (backlog mode) task graph

For each IN-scope item `<id>` in priority order, create the **full per-item task graph** (11 tasks per item with the qa/verify XOR collapsed — see "Per-phase task graph" in [SKILL.md](../SKILL.md) once it's updated to drop the standalone review task). Then add the run-level tasks:

```
TaskCreate(subject="run-doc-sync",      ...) ; addBlockedBy=["<last-id>-merge"]
TaskCreate(subject="run-final-verify",  ...) ; addBlockedBy=["run-doc-sync"]
TaskCreate(subject="run-close-out",     ...) ; addBlockedBy=["run-final-verify"]
```

The `<last-id>` is the last IN-scope item by priority. Sequential ordering means each item's `<id>-merge` task can be the gatekeeper for the next item's `<next-id>-branch` task — wire that edge too so the loop self-serializes via the graph rather than via orchestrator memory.

## Verdict file contracts (mode-specific deltas)

### Case 1

| File | Case 1 content delta |
|------|---------------------|
| `items/001-spec.md` | 5-line stub with `(inferred from plan)` markers; never overwritten by a brainstorming subagent |
| `items/001-grill.md` | **Does not exist.** Phase-gate check accepts absence iff PROGRESS shows `grill: ⏭️ user-authored input` |
| `items/001-plan.md` | Verbatim copy of user input; may carry inline `(autodev amendment)` lines added by orchestrator before impl |

### Case 3

| File | Case 3 content delta |
|------|---------------------|
| `MASTER-SPEC.md` | IN/OUT classification with one paragraph per OUT (blocker + unblock path) |
| `SKIPPED.md` | M rows from OUT classifications; orchestrator never re-tries these without explicit user instruction |
| `items/<id>-*.md` for each item | Identical to case 2 |
| `run-doc-sync.md` | New file at run level: `Verdict: PASS` line + list of doc changes verified against functional changes |
| `run-final-verify.md` | New file at run level: `Verdict: PASS` line + entry-point exercised on integrated feature branch |

## Subagent dispatch templates — additions

The existing templates in [subagent-prompts.md](references/subagent-prompts.md) cover every dispatch. Two new ones are needed for run-level gates in case 3:

### Run-level doc-sync (Sonnet)

```
Agent(
  model="sonnet",
  description="Run-level doc-sync for <run-dir>",
  prompt=<<EOF
You are dispatched by autodev to verify documentation stays current with the
N items merged in this run.

1. Read <run-dir>/MASTER-SPEC.md to enumerate IN-scope items.
2. Read each items/<id>-grill.md to find inline doc commits (CONTEXT.md, ADRs).
3. Run `git diff <base>...HEAD -- 'CONTEXT.md' 'docs/adr/**' 'README.md'`.
4. For each functional change in the diff (new module, new endpoint, new term),
   verify it has a corresponding doc edit. Missing doc → blocker.
5. Write <run-dir>/run-doc-sync.md per the verdict format. Verdict: PASS only
   when every functional change has matching doc coverage. Verdict: FAIL
   surfaces the missing docs as a per-item triage-fix re-entry — pick the most
   recent item whose grill should have caught the gap and re-dispatch the
   grill subagent.

Apply verification-before-completion: do not claim PASS without having read
the actual diff lines in this message.

Report under 200 words.
EOF
)
```

### Run-level final-verify (Sonnet)

```
Agent(
  model="sonnet",
  description="Run-level final /verify for <run-dir>",
  prompt=<<EOF
Invoke the /verify skill against the integrated feature branch for the run.
Smoke-test the end-to-end behavior — not item-by-item, but the cross-item
flow that the user would experience.

If the run touched a CLI entry, run the CLI. If it touched an HTTP server,
exercise an end-to-end request. If it's a library with no entry, escape-hatch
PASS with "No integrated entry point — per-item verifies sufficient."

Apply verification-before-completion. Write <run-dir>/run-final-verify.md.

Report under 150 words.
EOF
)
```

## File-by-file change list

### New refs in `autodev/references/`

| File | Purpose |
|------|---------|
| `mode-plan.md` | **NEW.** Plan-mode-specific contract: which tasks pre-complete, the spec-stub amendment rule, the entry point at subagent-driven-development. References every other case-2 phase doc for the actual gate behavior. |
| `mode-backlog.md` | **NEW.** Backlog-mode-specific contract: per-item recursion into case-2 workflow, cross-item ordering rules, run-level gates (`run-doc-sync.md` + `run-final-verify.md`). |
| `mode-spec.md` | **NEW (companion).** Spec-mode contract as a single document to round out the three-mode triad. Pulls together the existing per-phase references' "spec mode" sections. |

The three `mode-*.md` files become the per-mode entry index. The existing per-phase references stay as-is; the mode docs link into them.

### Edits to existing files

| File | Edit |
|------|------|
| `SKILL.md` | Add a "Mode index" section linking to the three new `references/mode-*.md` files. Replace the per-mode behavior table with a one-line summary that defers to those references. Update task-graph section: drop the standalone `<id>-review` task; collapse `<id>-qa` and `<id>-verify` into one task whose name depends on web-vs-non-web detection. |
| `references/grill.md` | Grill runs automatically in **case 3 only**. Cases 1 and 2 pre-complete grill `⏭️` in autonomous runs. In interactive mode a user may explicitly trigger grill for cases 1 or 2 — but the orchestrator must never auto-invoke it. Update the per-mode table and "Why spec/plan modes skip" section accordingly. |
| `references/intake.md` | After mode detection, also detect web vs non-web (presence of `package.json` + dev server, vs CLI / library / server-only) and record it in MASTER-PLAN.md. Link to the per-mode entry doc the orchestrator must read next. |
| `references/decompose.md` | "Single-task path" section split — link case 1 to `mode-plan.md`, case 2 to `mode-spec.md`. Remove the `gstack-*` mentions. |
| `references/phase-gate.md` | Add absence-OK gates: `grill.md` absent iff PROGRESS shows `⏭️` on grill (cases 1 and 2 in autonomous runs; case 3 always runs grill automatically); `spec.md` and `plan.md` must always exist. The post-ship gate accepts exactly ONE of `qa.md` / `verify.md` based on the MASTER-PLAN.md project-type flag. |
| `references/ship.md` | Drop the `gstack-ship` override path. Document the three jobs `/ship` performs (PR + docs + inline review capture). Document where to look in `/ship`'s output for the review verdict. |
| `references/qa.md` | Drop the `gstack-qa` override path. Tighten scope to web-only; non-web case is `references/verify.md` exclusively (not as a fallback). |
| `references/verify.md` | Re-scope from "post-ship verify for all" to "post-ship verify for non-web only". Library escape-hatch unchanged. |
| `references/review.md` | Drop `requesting-code-review` as a fallback dispatch — `/ship`'s built-in review is now mandatory. If a future ship tool lacks built-in review, the right answer is to fix ship, not add a parallel dispatch. |
| `references/drift-check.md` | Confirm explicitly: NO skill is invoked. The phase is in-prompt Sonnet logic via the `subagent-prompts.md` "Drift check" template. |
| `references/triage-fix.md` | Loop body now consumes 3 post-ship verdicts (one of qa/verify + review + pr-review). Re-dispatch only failed verifiers. |
| `references/final-validation.md` | Split into "Single-task runs" (cases 1, 2) and "Backlog runs" (case 3 with N≥2). Reference the new run-level subagent templates. |
| `references/subagent-prompts.md` | Add the two new run-level dispatch templates above. Confirm Drift template is in-prompt logic (no skill invocation). |
| `references/merge.md` | Verdict-files list updated: `{drift, ship, (qa|verify), review, pr-review}` + `grill` for **case 3 only** (cases 1 and 2: grill verdict accepted as absent when PROGRESS shows `⏭️`). The seven-file count from PLAN-quality-gates.md is replaced. |
| `references/red-flags.md` | New rationalizations: "case 1 — user gave a plan, so skip drift / ship / QA"; "case 3 — I'll merge items as a batch at the end so I can skip per-item ship"; "/qa and /verify can both run, more coverage is better" (NO — they're XOR by design); "I'll dispatch a separate review subagent in parallel with ship" (NO — review is captured inline by ship); "the spec looks under-grilled so I'll auto-run grill in case 2" (NO — in autonomous mode grill is always pre-completed; only the user can request it in interactive mode). |
| `references/cost-budget.md` | Per-mode line items rewritten: case 1 = 1 Sonnet impl + 1 Sonnet drift + 1 Sonnet (qa OR verify) + 1 Sonnet pr-review + fix×? (ship is orchestrator-direct, not a subagent dispatch — review captured inline). Case 2 = above + 1 Opus (plan only; grill is ⏭️ in autonomous runs — add 1 Opus grill if user invokes interactively). Case 3 = N × (3 Opus + 4 Sonnet) + 2 Sonnet run-level. |

## Open issues / risks

1. **Plan-mode spec stub fidelity.** The 5-line stub is the QA acceptance-criteria source in case 1. If the plan's verification points don't align with what would have been the acceptance criteria, QA's adversarial pass can't catch the gap. Mitigation: `mode-plan.md` mandates the orchestrator read the plan's verification points and copy them into the spec stub's `Acceptance criteria:` line before committing the stub.
2. **Backlog-mode N×Opus cost.** Each IN-scope item costs ~3 Opus dispatches (spec, grill, plan) before any Sonnet work. For N=10, that's 30 Opus subagent runs minimum. `cost-budget.md` must warn at intake when N ≥ 5; user can opt into a "spec/plan on Sonnet" override per-run (an explicit downgrade with a `Sonnet override:` line in MASTER-PLAN.md).
3. **Backlog-mode sequential ordering vs. dependency graph.** "Priority order, smallest first" is a heuristic. If item B depends on item A's code, the orchestrator must detect this and order accordingly. Today the spec subagent doesn't read sibling specs. Mitigation: `mode-backlog.md` adds a "dependency scan" step between decompose and the first item's spec — a tiny Sonnet dispatch that reads all MASTER-SPEC rows and proposes an ordering; orchestrator approves or amends, then locks it.
4. **Run-level doc-sync as a re-entry point.** If `run-doc-sync.md` says FAIL, the plan above re-dispatches the most recent item's grill. But re-grilling can rewrite ADRs that downstream items have already merged on top of — drift risk. Alternative: surface as a finding for the user with a one-line manual fix path. The first design is more autonomous; the second is safer. **Decision needed before applying.**
5. **Plan-mode `⏭️` task pre-completion.** Creating tasks just to mark them completed adds task-graph noise. An alternative is conditional graph construction (don't create the three tasks in plan mode). The trade-off is described in §"Per-mode task graph"; the noise is the lesser evil for resumability uniformity.

## Approval checklist

Before applying:
- [x] **User confirmed case 2 enters at plan** (decision #1) — grill is optional, interactive mode only; never auto-invoked
- [x] **User confirmed QA ⊕ verify is OR, not AND** (decision #10) — web → qa, non-web → verify
- [x] **User confirmed review captured by ship** (decision #11) — no separate review subagent
- [x] **User confirmed pr-review remains separate** (decision #12) — /code-review on open PR
- [x] **User confirmed gstack-* fallbacks removed** (decision #13)
- [ ] User confirms case 1 entry point (decision #2) — start at impl after pre-completing spec/grill/plan
- [ ] User confirms case 3 per-item recursion (decision #5) — no shortcuts
- [ ] User confirms run-level doc-sync re-entry behavior (issue 4) — re-grill vs. surface to user
- [ ] User confirms backlog dependency scan (issue 3) — Sonnet dispatch or input order

## Apply order (once approved)

1. New refs (3 files): `mode-plan.md`, `mode-backlog.md`, `mode-spec.md`
2. Update `references/grill.md` — grill auto-runs in case 3 only; cases 1 & 2 pre-complete it; interactive-only exception documented
3. Update `references/ship.md` — drop gstack-ship, add 3-jobs documentation
4. Update `references/qa.md` — web-only scope; drop gstack-qa
5. Update `references/verify.md` — non-web-only scope
6. Update `references/review.md` — drop requesting-code-review fallback
7. Update `references/drift-check.md` — confirm no skill invoked
8. Edit `references/subagent-prompts.md` (add 2 run-level templates; confirm drift template)
9. Edit `references/intake.md` (mode + web/non-web detection)
10. Edit `references/decompose.md` (single-task path → split links)
11. Edit `references/phase-gate.md` (absence-OK gate rules; qa|verify XOR)
12. Edit `references/triage-fix.md` (3-verdict loop body)
13. Edit `references/merge.md` (verdict-file list update)
14. Edit `references/final-validation.md` (single-task vs backlog split)
15. Edit `references/red-flags.md` + `cost-budget.md` (new rationalizations, cost lines)
16. Edit `SKILL.md` last (mode index + task-graph collapse for qa/verify XOR + drop review task)
17. Regenerate the architecture diagram (`docs/autodev-workflow.html`) — already updated in this iteration

## Companion artifact

The architecture diagram for this plan lives at `docs/autodev-workflow.html` (generated separately via the `architecture-diagram` skill). It visualizes the case-1 / case-2 / case-3 paths converging on the same per-item case-2 loop, with the skill name attached to each phase node.
