---
name: autodev
description: Use when given a single spec, single plan, or multi-item backlog to be implemented end-to-end without further input. Auto-detects 3 modes — backlog (decompose first, then loop), spec (single feature requirements → plan → implement), or plan (single ready-to-execute plan → implement). Each item runs spec→plan→branch→implement→ship→QA→review→fix→merge without stopping until done or explicitly skipped with a documented reason.
---

# Autodev

Autonomous end-to-end execution of a single feature *or* a multi-item backlog. Each phase delegates to a canonical skill — this file is the index; phase mechanics live in `references/`.

## When this skill fires

- User pastes or names a **backlog** (`BACKLOG.md`, `TODO.md`, list of issues, multi-feature spec)
- User pastes or names a **single spec file** with goals / acceptance criteria / constraints
- User pastes or names a **single plan file** with numbered steps, file paths, and commands ready to execute
- User says "work through this", "implement this end-to-end", "loop until done", "run this autonomously"
- User is leaving and wants work to continue without their input

## When this skill does NOT fire

- Casual single-task requests where the user wants to iterate turn-by-turn ("fix this bug", "add this feature")
- Pure research / exploration ("what does X do?")
- Pure testing work
- Tasks where the user is actively iterating with you turn-by-turn

## The 3 modes (auto-detected)

| Mode | Input shape | Decompose? | Brainstorming? | Writing-plans? |
|------|-------------|------------|----------------|----------------|
| **backlog** | ≥2 distinct items / features | yes | yes (per item) | yes (per item) |
| **spec** | Single feature; goals / acceptance / constraints, no concrete steps | no (N=1) | no — input *is* the spec | yes |
| **plan** | Single feature; numbered steps with file paths, exact commands, expected output | no (N=1) | no | no — input *is* the plan |

Detection runs in Phase 0 — see [references/intake.md](references/intake.md) → "Mode detection".

For single-task modes (spec, plan), the loop body still runs once. Only the upstream authoring phases the user already did themselves are skipped; every downstream gate (drift, ship, qa/verify, pr-review, merge) runs unchanged.

## Mode index

Each mode has a per-mode entry doc that defines the operating contract for that run — which authoring phases dispatch, which tasks are pre-completed, and where the post-ship gate runs. **After intake locks the mode, read the corresponding doc before starting Phase 1:**

| Mode | Entry doc | Entry point |
|------|-----------|-------------|
| **plan** | [references/mode-plan.md](references/mode-plan.md) | `impl` via `subagent-driven-development` (spec/grill/plan pre-completed ⏭️) |
| **spec** | [references/mode-spec.md](references/mode-spec.md) | `plan` via the `author` role and `writing-plans` when installed (spec + grill pre-completed ⏭️) |
| **backlog** | [references/mode-backlog.md](references/mode-backlog.md) | `spec` via the `author` role and `brainstorming` when installed (per item, after dependency scan) |

The post-ship quality gates (drift → ship → (qa⊕verify) ‖ pr-review → fix → merge) are **identical across all three modes**. The differences live entirely in the authoring phases (spec/grill/plan).

## The contract (be honest with yourself)

This skill promises:

- Every IN-scope item gets spec → grill (backlog mode only; optional/interactive in spec/plan — orchestrator never auto-invokes) → plan → impl → drift → ship PR → [(qa ⊕ verify) ‖ pr-review] → fix loop → merge (modes scoped per the table above)
- All state is durable on disk; a fresh session can resume from `<run-dir>/PROGRESS.md` (see [references/resumability.md](references/resumability.md))
- Items that genuinely need human input are **skipped with a written reason**, not silently abandoned
- Cosmetic review nits don't block; latent bugs and broken builds do
- The three quality goals:
  1. **Code quality** — every merged item is independently reviewed twice (in-flow during ship, then against the open PR) AND behaviorally verified; canonical skills or evidence-producing reviewer fallbacks may implement either review
  2. **No plan→impl drift** — the drift phase enforces this before ship; the merge gate refuses without a drift verdict
  3. **Docs stay current** — per-item grill writes `CONTEXT.md`/ADRs inline (backlog mode); Phase 3 doc-sync catches any gaps in spec/plan modes; run-level doc-sync gate refuses close-out if docs lag the code

This skill does NOT promise:

- That every item in the input is doable — some need SMEs, credentials, or org policy changes
- That "no stopping" applies to environmental blockers (rate limits, dead remote services)
- Zero-cost — dispatching subagents costs tokens; see [references/cost-budget.md](references/cost-budget.md)

## Instruction priority

User instructions in this turn override this skill. Applicable `AGENTS.md` and `CLAUDE.md` instructions come next, using the active runtime's native precedence. Don't enforce TDD if the user said "skip tests"; don't dispatch subagents if the user said "inline only"; don't run writing-plans if the user said "use my plan verbatim".

**What does NOT count as an override:** the user's downstream goal. "Fix this bug and resume <task>" is not a license to skip ship / QA / review — those gates are *how* the goal gets reached safely. The only valid override is an explicit, in-this-turn instruction naming the gate being skipped ("skip QA", "no PR — just merge locally", etc.). If you find yourself thinking "the user wants this fast, so I'll skip X", you are rationalizing — re-read [references/red-flags.md](references/red-flags.md).

## Red Flags — stop and re-read before any silent skip

The skill's textual contract has no teeth on its own. The full rationalization table is at [references/red-flags.md](references/red-flags.md) — **you MUST re-read it before [references/ship.md](references/ship.md) and before [references/merge.md](references/merge.md)**, because those are the two phases the orchestrator is most likely to skip with thoughts like:

- "tests pass, so QA is done" — **NO.** `npm test` is not QA. Web projects need `qa` — adversarial check + acceptance-criteria walkthrough. Non-web projects need `verify` — entry-point smoke with evidence. Neither is optional.
- "I'll just `git merge` locally — opening a PR is ceremony" — **NO.** Local merge silently bypasses ship + QA + review. One PR per item is canonical.
- "the user wants this fast, so skip the loop" — **NO.** See "Instruction priority" above.
- "we'll roll up all items into one PR at the end" — **NO** unless the user explicitly said `--rollup`. Retroactive rollup is the failure mode.

These four are the top four rationalizations. The full table at [references/red-flags.md](references/red-flags.md) covers more. If you catch yourself thinking any of them, stop, re-read, and proceed only after the [references/phase-gate.md](references/phase-gate.md) check passes.

## Protected branches (never auto-merge)

**Hard rule, overrides every phase:** autodev never merges a PR into a protected branch (`main`, `master`, `m2021`/versioned mainlines, `develop`, `dev`, `prod`, `production`, `staging`, `release/*`, `hotfix/*`, the repo's default branch) unless the user's invocation in this turn contained an explicit opt-in like *"merge to main"*, *"land on master"*, *"merge into m2021"*.

All sub-PRs land into a non-protected **feature branch**. If no feature branch is identifiable, autodev synthesizes one (`autodev/<run-slug>-feature`) off the default branch and leaves it open at the end of the run for the user to review and merge.

The pre-merge guardrail is mandatory — every `gh pr merge` call must first verify the PR's base is not protected. See [references/protected-branches.md](references/protected-branches.md) for the full list, opt-in detection rules, and pre-merge check.

## Runtime and role selection (subagent contract)

**Hard rule:** every subagent dispatch declares a provider-neutral role: `author`, `worker`, `reviewer`, or `scout`. Runtime-specific model binding belongs in [references/runtime.md](references/runtime.md), never in the universal phase contract.

| Role | Phases | Why |
|---|---|---|
| Orchestrator | intake, decompose, branch, ship, merge, close-out | Coordinates state and external side effects on the user's session model. |
| `author` | spec, grill, plan | Authoring defects cascade into every downstream phase, so this role uses the strongest planning configuration. |
| `worker` | implementation, fixes, unambiguous doc updates | Executes an approved contract and returns commit/test evidence. |
| `reviewer` | drift, QA, verify, reviews, final verification | Independently challenges implementation and requires fresh evidence. |
| `scout` | dependency scan and explicitly mechanical read-heavy analysis | Keeps bounded exploration fast without weakening verdict-producing gates. |

During intake, select `codex`, `claude`, or `generic`; resolve each role independently; and write `Runtime:` plus `Role bindings:` to `MASTER-PLAN.md`. Claude may bind roles to Opus/Sonnet/Haiku. Codex may use the optional custom agents in [references/codex-agents.md](references/codex-agents.md). If a binding is unavailable, inherit the session model for that role and record it.

See [references/subagent-prompts.md](references/subagent-prompts.md) for provider-neutral dispatch templates. Passing an unsupported inline `model=` argument is a bug; omitting the role is also a bug.

## PR shape: Mode A vs Mode B

Two legitimate shapes for landing the work. **Pick one upfront, record it in `MASTER-PLAN.md` (`PR shape: A` or `PR shape: B`), do not switch mid-run.**

| | **Mode A — per-item PRs (default)** | **Mode B — bundled PR (`--rollup`)** |
|---|-------------------------------------|--------------------------------------|
| **Selection** | Default — used unless the user explicitly opts into rollup | The user's invocation **this turn** said `--rollup` (or "one PR for everything", "bundled PR", "rollup", "single PR for the feature") |
| **Ship phase (per item)** | `ship` (or fallback) opens a PR for the sub-branch into the feature branch | First item: `ship` (or fallback) opens **one** PR for the feature branch into the user's chosen base. Subsequent items: the ship artifact references the same rollup PR URL; no new PR. |
| **QA + review (per item)** | Run against the per-item PR diff | Run against the sub-branch diff vs feature branch (not the rollup PR, which doesn't include this item yet) |
| **Merge phase (per item)** | `gh pr merge <PR#> --squash --delete-branch` | `git switch <feature-branch>` + `git merge --no-ff <sub-branch>` + push; rollup PR auto-updates |
| **Final landing** | Phase 3 leaves the feature branch open; user lands it themselves | Phase 3 leaves the rollup PR open with all items merged into the feature branch; user lands it themselves |
| **Pre-merge gate** | Protected-base + ship artifact + drift + grill{backlog} + 3 post-ship verdicts (qa|verify + review + pr-review) — see [references/merge.md](references/merge.md) | **Same gates.** The local `git merge --no-ff` does NOT bypass them. |
| **When to pick** | Default. Richer per-item review history. Each item's PR comments thread survives. | Small homogeneous batches where per-item PR overhead dominates. Loses per-item review history but keeps per-item ship/QA/review verdict files on disk. |

**The key invariant in both modes:** every item produces four on-disk verdict artifacts before its merge: `items/<id>-ship.md`, `items/<id>-qa.md` OR `items/<id>-verify.md` (XOR, based on project type), `items/<id>-review.md` (produced inside ship), and `items/<id>-pr-review.md`. The merge phase refuses to land work without all four. Mode B changes *how* the sub-branch lands (local `git merge` instead of `gh pr merge`); it does not relax *what* the merge requires.

**Forbidden:** silently switching from Mode A to "I'll just `git merge` locally" mid-run. That's not Mode B — that's bypassing the gate. Mode B requires (a) explicit user opt-in this turn and (b) ship/QA/review verdict files per item, same as Mode A. If you didn't get `--rollup` from the user, you're in Mode A. See [references/red-flags.md](references/red-flags.md) for the rationalizations this prevents.

**Retroactive rollup is forbidden:** you cannot implement multiple items in Mode A and then collapse to one PR at the end. The mode is set once in `MASTER-PLAN.md` after intake and stays there.

## Review → Fix exit contract (hard rule)

The per-item review→fix loop ([references/triage-fix.md](references/triage-fix.md)) exits **only** when ALL THREE post-ship verdicts satisfy:

1. **QA or Verify: PASS** — exactly one of (qa|verify) based on `Project type:` in MASTER-PLAN.md: acceptance criteria met, build green, tests green (or entry-point smoke PASS for non-web).
2. **Review: PASS or PASS-WITH-NITS** — produced inside ship from canonical evidence or a direct reviewer fallback; zero blocker or latent bugs.
3. **PR review: PASS or PASS-WITH-NITS** — canonical `code-review` or direct reviewer fallback against the open PR; zero high-confidence bugs.

There is no retry budget. There is no "looks stuck, mark BLOCKED and move on" escape hatch. Each round of findings → dispatch a fresh `worker` fix subagent reading the prior round's report → re-run **failing verdict producers only** → re-triage → repeat.

The only legitimate exits from the loop are the **environmental** stops in [references/stop-conditions.md](references/stop-conditions.md): missing auth, broken build infra, explicit user instruction earlier in the session, or the declared token-budget ceiling. Technical "stuck" does not count — keep iterating with fresh context.

Rationale: silently abandoning items with unfixed bugs (especially latent ones surfaced by review) is the failure mode this skill exists to prevent. Token cost is bounded by the budget ceiling; quality regressions are not bounded if we let the loop bail.

## Unknowns ledger & implementation notes (run-wide contract)

Autonomous runs make decisions the user never sees. Three mechanisms make them reviewable instead of invisible (details live in the phase references; this is the index-level contract):

1. **Implementation notes** — every implement subagent writes `<run-dir>/items/<id>-notes.md`: one bullet per deviation from the plan (`No deviations.` when clean); orchestrator records triage outcomes on the same bullets. See [references/implement.md](references/implement.md).
2. **Grill auto-accept → ledger** — in backlog mode, every auto-accepted grill decision is appended to `<run-dir>/UNKNOWNS.md` → Decision Review Queue with a 中文一句话 per decision (or an explicitly configured global ledger). See [references/grill.md](references/grill.md).
3. **Per-item quizzes + close-out index** — Phase 3 writes one bilingual, non-blocking quiz per IN-scope item (`<run-dir>/items/<id>-quiz.md`: what changed, the key decision + rejected alternative, how to break/verify it), aggregates deviations (≤5 bullets in PROGRESS.md; intent-changing ones → ledger), and writes `<run-dir>/QUIZ.md` as an **index that lists every per-item quiz** plus any cross-cutting run questions, then ends on a `Next:` footer. Quizzes are non-blocking — they never gate close-out (not part of the workflow-completeness audit). See [references/final-validation.md](references/final-validation.md).

These are not optional polish — they are the compensation for the user being out of the loop. A run that merges cleanly but leaves no reviewable decision trail has failed the user's standing requirement ("all unknowns written down for routine review").

---

## Required skill invocations

Each loop phase MUST invoke its canonical skill **unless the mode says otherwise** (see the per-phase reference for the per-mode rules and rationale).

| Phase | Required skill | Mode skips | Reference |
|-------|---------------|------------|-----------|
| Per-item **spec** | `brainstorming` when installed; bundled spec contract otherwise | skipped in **spec** and **plan** modes (user already authored) | [references/spec.md](references/spec.md) |
| Per-item **grill** | `grill-with-docs` (auto-accept override) | skipped in **spec** and **plan** modes (pre-completed ⏭️ in autonomous runs); runs in **backlog** mode automatically; may run in spec/plan when user explicitly requests in interactive mode — **orchestrator MUST NOT auto-invoke** | [references/grill.md](references/grill.md) |
| Per-item **plan** | `writing-plans` when installed; bundled plan contract otherwise | skipped in **plan** mode (user already authored) | [references/plan.md](references/plan.md) |
| **Implement** | `subagent-driven-development` when installed; bundled implementation contract otherwise | never skipped | [references/implement.md](references/implement.md) |
| **Drift check** | (in-prompt logic — diff vs plan checklist) | never skipped | [references/drift-check.md](references/drift-check.md) |
| **Ship** (open PR) | `ship` (primary), `gh pr create` (last resort when ship unavailable) | never skipped | [references/ship.md](references/ship.md) |
| **QA** (web projects only) | `qa` — browser-driven 10-phase QA | dispatched only in web projects; non-web uses Verify instead (XOR — see MASTER-PLAN.md `Project type:`) | [references/qa.md](references/qa.md) |
| **Verify** (non-web projects only) | `verify` (primary), project smoke command (fallback), library escape hatch | dispatched only in non-web projects; web uses QA instead (XOR) | [references/verify.md](references/verify.md) |
| **Review** | Produced inside ship from canonical evidence or a direct `reviewer` fallback | never skipped; no separate review task | [references/review.md](references/review.md) |
| **PR review** | `code-review` when installed; direct `reviewer` fallback otherwise | never skipped | [references/pr-review.md](references/pr-review.md) |
| Run-level **doc-sync** | (in-prompt logic + `git diff`) | never skipped (runs once at end of Phase 2) | [references/doc-sync.md](references/doc-sync.md) |
| Phase-gate discipline | fresh verification evidence from the bundled gate contract | applies to every phase | [references/phase-gate.md](references/phase-gate.md) |

---

## Per-phase state graph (mandatory)

**A single task per item is wrong.** When the whole item is one status, the orchestrator can mark it complete after `git merge` without noticing ship, QA, or review were skipped. Track one state per phase in `PROGRESS.md`; mirror the same dependency graph in the runtime's task/plan API when one is available.

At the start of each IN-scope item, create or verify the following phase states (using `<id>` = the zero-padded ordinal):

| Task subject | blockedBy | Purpose |
|--------------|-----------|---------|
| `<id>-spec` | — | Per-item spec (skipped task in spec/plan modes — mark `completed` immediately with ⏭️ note) |
| `<id>-grill` | `<id>-spec` | Spec hardening + doc sync (backlog mode only — auto-run; pre-completed ⏭️ in spec and plan modes) |
| `<id>-plan` | `<id>-grill` | Per-item plan (skipped task in plan mode) |
| `<id>-branch` | `<id>-plan` | Cut sub-branch |
| `<id>-impl` | `<id>-branch` | Implementation subagent |
| `<id>-drift` | `<id>-impl` | Drift check (plan vs diff) — must PASS before ship |
| `<id>-ship` | `<id>-drift` | Open PR via `ship`; produce review verdict from canonical evidence or direct reviewer fallback (no separate review task) |
| `<id>-qa` OR `<id>-verify` | `<id>-ship` | **Exactly one created** based on `Project type:` in MASTER-PLAN.md: `<id>-qa` for web (`qa`), `<id>-verify` for non-web (`verify`). Never both. |
| `<id>-pr-review` | `<id>-ship` | Canonical `code-review` or direct `reviewer` fallback on the open PR (distinct surface from in-flow review) |
| `<id>-fix` | `<id>-qa` (or `<id>-verify`), `<id>-pr-review` | Triage + fix loop consuming the 3 post-ship verdicts (qa/verify + review + pr-review) |
| `<id>-merge` | `<id>-grill`, `<id>-drift`, `<id>-ship`, `<id>-qa` (or `<id>-verify`), `<id>-pr-review`, `<id>-fix` | Pre-merge gate + `gh pr merge` |

**Wiring:** `spec → grill → plan → branch → impl → drift → ship → {qa XOR verify, pr-review} → fix → merge`. Ship owns both `<id>-ship.md` and the in-flow `<id>-review.md`; there is no separate review task.

**Mark a phase complete immediately after its [references/phase-gate.md](references/phase-gate.md) check passes.** Update `PROGRESS.md` first, then mirror the result into the runtime task API if present. Do not batch updates.

If merge is recorded complete while ship, the active behavioral verifier, in-flow review, or PR review is still open, reopen the merge state and repair the skipped gate. On-disk artifacts and git state remain authoritative even if an ephemeral task API disagrees.

---

## State machine

```
[Intake + mode detect] → [Decompose if backlog else skip] → [Loop N times] → [Doc-sync + final verify] → [Done]
                                                                   │
                                                                   ├─ spec step:
                                                                   │   - backlog: brainstorming → spec.md
                                                                   │   - spec   : copy user input → spec.md
                                                                   │   - plan   : synthesize stub → spec.md
                                                                   │
                                                                   ├─ grill step (backlog mode only — pre-completed ⏭️ in spec and plan modes):
                                                                   │   - grill-with-docs (auto-accept) → CONTEXT.md/ADRs + refined spec
                                                                   │
                                                                   ├─ plan step:
                                                                   │   - backlog/spec: writing-plans → plan.md
                                                                   │   - plan        : copy user input → plan.md
                                                                   │
                                                                   └─ branch → impl → drift → ship PR
                                                                                                  │
                                                                                                  ↓
                                                                       [ (qa ⊕ verify) ‖ pr-review ]  +  review captured inline by ship
                                                                                                  │
                                                                                                  ↓
                                                                                  triage ←── findings (from 3 verdicts)
                                                                                    │
                                                                                    ├─ blocker → fix → re-run FAILING verifier(s)
                                                                                    └─ all 3 PASS / PASS-WITH-NITS
                                                                                           ↓
                                                                                       merge → update tracker → next item

   loop only exits when ALL THREE post-ship verdicts are PASS / PASS-WITH-NITS:
     (qa|verify) + review (from ship inline) + pr-review
   (no retry budget — environmental stops only, see stop-conditions.md)
```

For N=1 (single-task modes), the loop runs once and Phase 3 collapses to a build/test sanity check (no cross-item interaction analysis needed).

## Phase index

### Phase 0 — Intake (and mode detection)
[references/intake.md](references/intake.md) — read target, select runtime, classify mode (backlog / spec / plan), detect feature branch, use at most one consolidated clarification, compute `<run-dir>`, write `.autodev-current`.

### Phase 1 — Decompose & write to disk
[references/decompose.md](references/decompose.md) — naming the run dir, directory structure, MASTER-SPEC/PLAN/PROGRESS/SKIPPED contents, commit design artifacts. For single-task modes (spec, plan), this phase produces a **degenerate** version: same structure, one IN row, empty SKIPPED.

### Phase 2 — Per-item loop

For each IN-scope item, in priority order (small/low-risk items first to validate the loop; trivially N=1 for single-task modes):

0. **Initialize the per-phase state graph for this item** (see "Per-phase state graph" above); mirror it into a runtime task API when available
1. [references/spec.md](references/spec.md) — invoke `brainstorming` when installed **unless** mode is spec or plan; otherwise use the bundled contract
2. [references/grill.md](references/grill.md) — invoke `grill-with-docs` in auto-accept mode **only in backlog mode**; pre-completed ⏭️ in spec and plan modes. Do NOT auto-invoke in spec or plan mode even if the spec looks under-grilled.
3. [references/plan.md](references/plan.md) — invoke `writing-plans` when installed **unless** mode is plan; otherwise use the bundled contract
4. [references/branch.md](references/branch.md) — create sub-branch
5. [references/implement.md](references/implement.md) — use `subagent-driven-development` when installed or the bundled implementation contract
6. [references/drift-check.md](references/drift-check.md) — dispatch drift subagent; **must PASS before ship** (FAIL routes through triage-fix)
7. [references/ship.md](references/ship.md) — **`ship` primary** (opens PR + updates docs + captures canonical review evidence when available), `gh pr create` last resort; a direct `reviewer` fallback supplies review evidence when needed; one PR per item, no local-merge shortcut
8. **Two parallel post-ship dispatches** when concurrency is available (two role-based dispatches) + inline review already captured:
   - **Exactly ONE of** (based on `Project type:` in MASTER-PLAN.md — XOR, never both):
     - [references/qa.md](references/qa.md) — **`qa`** → `<id>-qa.md` (web projects)
     - [references/verify.md](references/verify.md) — **`verify`** → `<id>-verify.md` (non-web projects)
   - [references/pr-review.md](references/pr-review.md) — **`code-review` or direct `reviewer` fallback** → `<id>-pr-review.md` (runs in parallel with the qa/verify dispatch)
   - Review verdict (`<id>-review.md`) is already written — confirm it exists (captured from canonical ship evidence or produced by the direct `reviewer` fallback inside step 7)
9. [references/triage-fix.md](references/triage-fix.md) — triage findings from 3 post-ship verdicts (qa|verify + review + pr-review), fix loop, re-run FAILING verifier(s) only
10. [references/merge.md](references/merge.md) — **pre-merge gate** (protected-base + ship + drift + grill{backlog} + 3 post-ship verdicts), then squash-merge, update PROGRESS.md

**After every step:** run the [references/phase-gate.md](references/phase-gate.md) check before marking the corresponding column ✅ and the corresponding task `completed`. The gate is the structural backstop for the "I'll just mark it done" rationalization (see [references/red-flags.md](references/red-flags.md)).

### Phase 3 — Final validation
[references/final-validation.md](references/final-validation.md) — workflow-completeness audit (every IN-scope item has the required per-item verdict files: drift + ship + qa|verify + review + pr-review, plus grill in backlog mode only; spec/plan modes: grill absence OK when PROGRESS shows ⏭️), then cross-cutting build/tests, [references/doc-sync.md](references/doc-sync.md), run-level [references/verify.md](references/verify.md) smoke-test, web/docs diff vs base, **feature-branch PR (opened, not merged — into the default branch as a roll-up review surface for the user)**, close-out. Scales to N: full cross-item analysis for backlog mode; build/test sanity check for single-task modes.

## Supporting references

- [references/red-flags.md](references/red-flags.md) — rationalization table; re-read before ship and before merge to catch silent skips
- [references/phase-gate.md](references/phase-gate.md) — structural pre-advance check; required artifacts per phase, refuses to advance without them
- [references/protected-branches.md](references/protected-branches.md) — protected branch list, explicit-opt-in detection, mandatory pre-merge guardrail, synthetic feature branch creation
- [references/resumability.md](references/resumability.md) — locate run dir on fresh session, recovery matrix when git and tracker disagree
- [references/stop-conditions.md](references/stop-conditions.md) — hard stops vs. things that look like stopping but aren't
- [references/runtime.md](references/runtime.md) — runtime selection, role bindings, portable skill invocation, and durable task-state rules
- [references/codex-agents.md](references/codex-agents.md) — optional Codex custom-agent templates
- [references/subagent-prompts.md](references/subagent-prompts.md) — provider-neutral spec / grill / plan / implementation / drift / QA / verify / review / pr-review / fix templates
- [references/cost-budget.md](references/cost-budget.md) — per-mode cost estimate, when to warn the user upfront

## Quick start (your very first action when this skill fires)

1. **Read the target file in full** (or, if input is a chat description, treat as single-feature)
2. **Detect mode** (see [references/intake.md](references/intake.md) → "Mode detection"): backlog / spec / plan. State the inference in one line.
3. **Derive the slug from intent** (see [references/decompose.md](references/decompose.md) → "Naming the run dir"); compute `<run-dir>` = `docs/<YYYY-MM-DD>-<slug>/`; create `docs/` if it doesn't exist; create `<run-dir>`; write `.autodev-current`; add `.autodev-current` to `.gitignore` if needed
4. **Write `<run-dir>/MASTER-SPEC.md`** with the IN/OUT classification (single-task modes: one IN row, no OUT)
5. **If anything is genuinely ambiguous** (mode unclear, base branch unclear), ask ONCE using the runtime's input mechanism, combining all clarifications; if no structured input tool exists, ask directly
6. **Write `<run-dir>/MASTER-PLAN.md`** (note the mode), **`PROGRESS.md`**, and **`SKIPPED.md`** (empty for single-task modes)
7. **In spec mode**: copy the user-provided spec to `<run-dir>/items/001-spec.md`. **In plan mode**: copy the user-provided plan to `<run-dir>/items/001-plan.md` AND write a 5-line spec stub to `<run-dir>/items/001-spec.md` capturing the goal inferred from the plan.
8. **Commit + push the design artifacts** (the run dir, not `.autodev-current`)
9. **Begin Phase 2** with the smallest item — start at [references/spec.md](references/spec.md)
