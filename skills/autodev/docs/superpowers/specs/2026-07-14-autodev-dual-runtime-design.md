# Autodev dual-runtime model routing design

## Goal

Make `autodev` usable by both Claude Code and OpenAI Codex without weakening its phase gates, durable artifacts, or autonomous execution contract.

The current workflow encodes Claude implementation details directly in its behavior: Anthropic model names, `Agent(model=...)`, Claude task primitives, `CLAUDE.md`, `.claude` paths, slash-command assumptions, and a Claude-specific browser dependency. Codex supports skills and subagents, but model binding and orchestration use different configuration surfaces.

## Chosen approach

Use provider-neutral workflow roles in the core skill and move provider-specific behavior into runtime adapters.

The core roles are:

| Role | Responsibility | Capability requirement |
|---|---|---|
| `author` | Spec, grill, and plan authoring | Strong multi-step reasoning; high effort |
| `worker` | Implementation and fixes | Strong coding and tool use; medium effort |
| `reviewer` | Drift, QA, verification, and reviews | Strong critical reasoning; high effort; read-only where possible |
| `scout` | Dependency scans and other mechanical read-heavy work | Fast, cost-efficient analysis; low or medium effort |

Every dispatch declares a role. The runtime adapter binds that role to a model and invocation mechanism. Model names do not appear in the provider-neutral phase contract.

### Claude adapter

- `author` maps to Opus.
- `worker` and `reviewer` map to Sonnet.
- `scout` maps to Haiku when a task is explicitly approved for the lightweight tier; otherwise it maps to Sonnet.
- Dispatch may use Claude's inline `Agent(model=...)` form when that surface is available.

### Codex adapter

- Prefer project or personal custom agents defined in `.codex/agents/*.toml` or `~/.codex/agents/*.toml`.
- Bind `author` to a demanding Codex model with high reasoning effort.
- Bind `worker` to a capable Codex model with medium reasoning effort.
- Bind `reviewer` to a capable Codex model with high reasoning effort and read-only sandboxing where the phase does not write artifacts.
- Bind `scout` to a faster, lower-cost Codex model with low or medium reasoning effort.
- If named custom agents are unavailable, inherit the session model, keep the role-specific prompt, and record `Model routing: inherited session model` in the run plan. Do not invent an unsupported inline `model=` argument.

Codex templates will use current documented defaults as examples, not permanent requirements:

- `gpt-5.6` with high effort for `author` and `reviewer`.
- `gpt-5.6` with medium effort for `worker`.
- `gpt-5.6-terra` with medium effort for `scout`.

Users may change these bindings to models available in their account without editing the workflow contract.

## Runtime selection

Add `references/runtime.md` as the single entry point for runtime detection and binding.

Detection is based on the active orchestrator, not repository files or model-name guessing:

1. An explicit runtime instruction in the current user turn wins, including for a resumed run. When it changes a persisted runtime, record `Runtime changed: <old> → <new> (explicit user override)` before dispatching more work.
2. Otherwise an existing `Runtime: codex|claude|generic` line in a resumed `MASTER-PLAN.md` wins. A resumed run never silently changes runtime.
3. Otherwise use the product/runtime identity supplied to the active session: Codex sessions select `codex`; Claude Code sessions select `claude`.
4. If product identity is unavailable, inspect callable orchestration tools. Codex collaboration/subagent tools select `codex`; Claude `Agent` plus task primitives select `claude`.
5. If both tool families appear, prefer the active session's product identity. If that is also unavailable, select `generic` rather than guessing.
6. `AGENTS.md`, `CLAUDE.md`, `.codex/`, and `.claude/` files never select the runtime; mixed repositories commonly contain more than one.
7. Record `Runtime:` and a `Role bindings:` block in `MASTER-PLAN.md` before the first dispatch.

The core skill must never require a runtime-specific call shape as a universal invariant.

### Generic adapter

The generic adapter is the deterministic portability fallback:

- All roles inherit the active session model; record each binding as `inherited:session-default` or the visible session model ID.
- Use a generic subagent/delegation facility when one exists and accepts the role prompt. If no such facility exists, the orchestrator executes the phase directly from its bundled reference contract.
- Invoke installed skills using the runtime's documented mechanism. If no skill invocation mechanism exists, use the evidence-producing bundled fallback in the phase matrix.
- Use `PROGRESS.md` and on-disk artifacts as the only task state; do not require an ephemeral task API.
- Preserve the same phase roles in prompts and artifacts even when one session model performs every role.
- Record `Runtime: generic` and the inherited bindings before work begins.

### Codex role resolution

Resolve each role independently so partial installations degrade predictably:

1. Ask Codex to use the exact custom-agent name `autodev_author`, `autodev_worker`, `autodev_reviewer`, or `autodev_scout`.
2. Let Codex's native configuration layering resolve project-scoped versus personal definitions; do not duplicate that precedence in the skill.
3. If the named agent is absent, invalid, unavailable to the account, or cannot be selected by the current Codex surface, inherit the session model for that role and retain the role prompt.
4. Record the resolved value per role as either `custom:<name>` or `inherited:<session model if visible, otherwise session-default>`.
5. Failure of one custom role does not disable other valid roles. Never substitute one role's custom agent for another role.
6. Runtime permissions remain authoritative. A custom agent cannot widen the parent session's sandbox or approval policy.

Custom agents are optional configuration, not files the skill installs automatically.

## Phase-to-role and fallback matrix

This table is the exhaustive routing source. Phase references may add prompt detail but may not change the role or fallback semantics.

| Phase | Role / owner | Writes? | Canonical skill | Evidence-producing fallback | Artifact / stop behavior |
|---|---|---:|---|---|---|
| Intake and decomposition | orchestrator | yes | bundled references | direct execution | `MASTER-*`, `PROGRESS.md`, `SKIPPED.md`; stop only for a documented hard blocker |
| Dependency scan | `scout` | no | bundled prompt | orchestrator performs the same read-only scan | ordered IDs recorded by orchestrator in `MASTER-PLAN.md` |
| Spec | `author` | yes | `brainstorming` when installed | bundled `spec.md` contract | `<id>-spec.md`; missing file blocks plan |
| Grill | `author` | yes | `grill-with-docs` when installed | bundled `grill.md` checklist and verdict | `<id>-grill.md` in backlog mode; unresolved decisions stop or enter the ledger |
| Plan | `author` | yes | `writing-plans` when installed | bundled `plan.md` contract | `<id>-plan.md`; missing verification command blocks implementation |
| Branch | orchestrator | yes | bundled `branch.md` | direct git commands | branch existence is the gate |
| Implement | `worker` | yes | `subagent-driven-development` when installed | bundled implementation prompt | commit SHA plus `<id>-notes.md`; failures return to implementation |
| Drift | `reviewer` | verdict only | bundled drift prompt | orchestrator runs identical diff checklist | `<id>-drift.md`; FAIL enters fix loop before ship |
| Ship | orchestrator | yes | `ship` when installed | `gh pr create` | `<id>-ship.md`; this phase also owns production of `<id>-review.md` |
| In-flow review | `ship` output, otherwise `reviewer` inside ship phase | verdict only | ship's review steps | direct reviewer-role diff review | `<id>-review.md`; no separate review task; missing/FAIL blocks post-ship completion |
| Web QA | `reviewer` | verdict only | `qa` when installed | direct acceptance-criteria/browser walkthrough when browser tooling exists | `<id>-qa.md`; lack of real browser evidence is a hard stop for web work |
| Non-web verify | `reviewer` | verdict only | `verify` when installed | detected build/test/smoke commands and library escape hatch | `<id>-verify.md`; no evidence means FAIL, not PASS |
| PR review | `reviewer` | verdict only | `code-review` when installed | direct independent review against the open PR/diff | `<id>-pr-review.md`; unavailable canonical skill never creates a fake PASS |
| Fix | `worker` | yes | `subagent-driven-development` when installed | bundled fix prompt | commit SHA; rerun only failed verdict producers |
| Merge | orchestrator | yes | bundled `merge.md` | none | all artifact gates must pass before merge |
| Run doc-sync | `reviewer` for audit, `worker` only for unambiguous doc fixes | yes | bundled `doc-sync.md` | orchestrator executes same diff/audit | `doc-sync.md`; decision-shaped gaps stop for human review |
| Run final verification | `reviewer` | verdict only | `verify` when installed | integrated smoke commands/library escape hatch | `final-verify.md`; FAIL blocks close-out |
| Close-out | orchestrator | yes | bundled final-validation contract | direct execution | final PR and durable summary; protected branch is never auto-merged without opt-in |

## Orchestration portability

Replace runtime-specific primitives with behavioral contracts:

- `TaskCreate`/`TaskUpdate`/`TodoWrite`: maintain the same dependency graph in the runtime's task or plan facility when available; always mirror authoritative state in `PROGRESS.md` so resumability does not depend on an ephemeral task API.
- `AskUserQuestion`: ask at most one consolidated clarification using the runtime's input mechanism; if unavailable, ask directly in conversation.
- `Skill(skill="name")`: explicitly invoke or load the named installed skill using the runtime's supported skill mechanism. In Codex prompts use `$skill-name` when an explicit mention is required.
- `CLAUDE.md`: read applicable `AGENTS.md` and `CLAUDE.md`; the current runtime's native instruction file has precedence after explicit user instructions.
- Branch names use `autodev/<slug>-<id>` rather than `claude/<slug>-<id>`.
- The unknowns ledger defaults to `<run-dir>/UNKNOWNS.md`; an explicit user-configured global ledger may override it.

## Skill dependency portability

The workflow must distinguish required behavior from optional installed skill names.

For each phase, follow the phase-to-role matrix:

1. Use the named canonical skill when installed.
2. Otherwise execute the phase's bundled reference contract directly.
3. Never fabricate a PASS when neither the canonical skill nor a real evidence-producing fallback is available.

Remove the `superpowers:` namespace from universal requirements. Existing installed skills such as `brainstorming`, `grill-with-docs`, `qa`, and `ship` may still be used. Missing dependencies such as `writing-plans`, `subagent-driven-development`, `verification-before-completion`, `verify`, and `code-review` use the bundled phase instructions or documented fallbacks.

For browser QA, use the installed `qa` workflow and whatever browser capability the runtime exposes. Do not require `claude-in-chrome` specifically.

### Canonical review and task graph

The current active files disagree about review ownership. This migration resolves the contradiction as follows:

- Ship owns both `<id>-ship.md` and `<id>-review.md`.
- When the canonical ship skill produces review findings, the orchestrator captures them.
- When ship is unavailable or does not produce review evidence, ship dispatches a `reviewer` fallback before the ship phase can complete.
- There is no separate `<id>-review` task. The `<id>-ship` task is incomplete until both artifacts exist.
- Post-ship parallel tasks are exactly `(qa XOR verify)` and `pr-review`.
- `pr-review` always uses an evidence-producing direct reviewer fallback if the canonical `code-review` skill is unavailable. A skipped review is not encoded as `Verdict: PASS`.

The canonical task dependencies are:

`spec → grill → plan → branch → implement → drift → ship → {qa XOR verify, pr-review} → fix → merge`

`ship` produces the in-flow review artifact, and `merge` gates on the ship, drift, active behavioral verifier, in-flow review, PR review, and fix artifacts. Runtime task APIs are optional mirrors; `PROGRESS.md` plus artifact checks are authoritative.

## Files to change

Primary active contract:

- `SKILL.md`
- `references/subagent-prompts.md`
- `references/runtime.md` (new)
- `references/codex-agents.md` (new templates and installation guidance)

Claude-specific references requiring direct edits:

- `references/branch.md`
- `references/cost-budget.md`
- `references/decompose.md`
- `references/drift-check.md`
- `references/final-validation.md`
- `references/grill.md`
- `references/implement.md`
- `references/intake.md`
- `references/mode-backlog.md`
- `references/mode-plan.md`
- `references/mode-spec.md`
- `references/phase-gate.md`
- `references/plan.md`
- `references/pr-review.md`
- `references/qa.md`
- `references/red-flags.md`
- `references/review.md`
- `references/spec.md`
- `references/ship.md`
- `references/triage-fix.md`
- `references/verify.md`
- `references/merge.md`

Historical files under `docs/` are not active runtime instructions and will not be mechanically rewritten. This design document is the exception because it records the migration.

## Validation

Static validation must demonstrate:

1. No active `SKILL.md` or `references/` rule claims that every runtime accepts `Agent(model=...)`.
2. Every subagent phase declares one of the four provider-neutral roles.
3. Claude and Codex bindings are documented in one runtime reference.
4. Codex agent templates contain valid required fields: `name`, `description`, and `developer_instructions`; model and reasoning settings are explicit examples.
5. Active references contain no hardcoded `/Users/snow/.claude` path, `claude/` branch prefix, or `claude-in-chrome` requirement.
6. Missing optional phase skills have evidence-producing fallbacks.
7. The phase order, verdict artifacts, protected-branch rule, and merge gates remain unchanged.

Run text searches for prohibited runtime-specific invariants and manually inspect all remaining Claude/Codex mentions to ensure they are confined to adapter documentation.

Behavioral validation uses dry-run scenario walkthroughs against the same artifact and merge-gate assertions:

1. Claude runtime with all canonical skills.
2. Codex runtime with all four custom agents and canonical skills.
3. Codex runtime with only some custom agents; missing roles inherit independently.
4. Codex runtime with no custom agents; all roles inherit the session model.
5. Mixed repository containing both `AGENTS.md` and `CLAUDE.md`; runtime follows the active product identity or explicit override.
6. Missing ship skill; `gh pr create` plus reviewer fallback produces both ship and review artifacts.
7. Missing code-review skill; direct independent reviewer produces a real PR-review verdict.
8. Missing web browser capability; web QA stops rather than fabricating PASS.
9. Missing non-web verify skill; detected smoke commands or the documented library escape hatch produce evidence.

Each scenario must preserve the same canonical phase order and must refuse merge when any required artifact is absent or failing.

## Non-goals

- Rewriting historical planning documents.
- Changing phase order, artifact formats, protected-branch behavior, or review standards.
- Installing global Codex custom agents automatically.
- Guaranteeing availability of any specific model across all accounts.
- Creating a plugin bundle in this migration.
