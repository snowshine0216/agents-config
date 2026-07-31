# Runtime adapter and role routing

Read this file during intake, before the first subagent dispatch. The workflow declares roles; this adapter binds those roles to the active runtime.

## Runtime selection

Select exactly one runtime and record it in `MASTER-PLAN.md`.

1. An explicit `codex`, `claude`, or `generic` runtime instruction in the current user turn wins. On resume, record an intentional change as `Runtime changed: <old> → <new> (explicit user override)`.
2. Otherwise preserve the `Runtime:` already recorded in a resumed run.
3. Otherwise use the active product identity supplied by the session: Codex selects `codex`; Claude Code selects `claude`.
4. If product identity is unavailable, inspect callable orchestration tools. Codex collaboration/subagent tools select `codex`; Claude `Agent` plus task primitives select `claude`.
5. If both appear and product identity is unavailable, select `generic` rather than guessing.

Repository files never select the runtime. A repository may legitimately contain both `AGENTS.md` and `CLAUDE.md`, plus both `.codex/` and `.claude/` configuration.

Record:

```markdown
Runtime: codex | claude | generic
Role bindings:
- author: <binding>
- worker: <binding>
- reviewer: <binding>
- scout: <binding>
```

## Provider-neutral roles

| Role | Use for | Capability floor |
|---|---|---|
| `author` | Spec, grill, and plan authoring | Strong multi-step reasoning; high effort |
| `worker` | Implementation, fixes, and unambiguous doc updates | Strong coding/tool use; medium effort |
| `reviewer` | Drift, QA, verification, and code review | Strong critical reasoning; high effort; read-only when the phase does not write project files |
| `scout` | Dependency scans and mechanical read-heavy analysis | Fast, cost-efficient analysis; low or medium effort |

Every dispatch names one role. Model binding belongs here, not in phase instructions.

## Claude adapter

Use the runtime's supported agent call shape:

| Role | Default binding |
|---|---|
| `author` | Opus |
| `worker` | Sonnet |
| `reviewer` | Sonnet |
| `scout` | Haiku only for explicitly mechanical tasks; otherwise Sonnet |

Inline `model=` is valid only inside the Claude adapter. If a configured model is unavailable, inherit the session model for that role and record the fallback.

## Codex adapter

Prefer these optional custom-agent names:

| Role | Custom agent |
|---|---|
| `author` | `autodev_author` |
| `worker` | `autodev_worker` |
| `reviewer` | `autodev_reviewer` |
| `scout` | `autodev_scout` |

Resolve roles independently:

1. Ask Codex to use the exact custom-agent name.
2. Let Codex's native configuration layering resolve project versus personal definitions.
3. If that role is absent, invalid, unavailable to the account, or not selectable on the current surface, inherit the session model for that role and retain the role prompt.
4. Record `custom:<name>` or `inherited:<visible-model-or-session-default>`.
5. Never substitute one role's custom agent for another role.

Custom agents cannot widen the parent sandbox or approval policy. See [codex-agents.md](codex-agents.md) for templates.

## Generic adapter

- Bind all roles to `inherited:<visible-model-or-session-default>`.
- Use a generic delegation facility when available; otherwise the orchestrator executes the bundled phase contract directly.
- Use installed skills through the runtime's supported mechanism. When unavailable, use the evidence-producing fallback in the phase reference.
- Use `PROGRESS.md` and on-disk artifacts as authoritative task state.

## Dispatch notation

Reference files use this provider-neutral notation:

```text
Dispatch(
  role="reviewer",
  task="Drift check for item <id>",
  prompt="..."
)
```

Translate it through the selected adapter. Do not pass unsupported parameters to a runtime tool.

## Skill invocation

When a phase names a canonical skill:

1. Use it if installed, with the runtime's native skill mechanism. Codex explicit mentions use `$skill-name`; Claude may use its skill tool.
2. Otherwise follow the bundled phase reference directly.
3. Require real evidence from either path. Missing tooling never becomes a fabricated PASS.

## Instruction files and durable state

- Explicit user instructions win.
- Read applicable `AGENTS.md` and `CLAUDE.md` files. Apply the active runtime's native instruction precedence while honoring compatible instructions from the other file.
- Runtime task/plan APIs are optional mirrors. `PROGRESS.md`, verdict artifacts, and git state are authoritative and sufficient for resume.
- Default the unknowns ledger to `<run-dir>/UNKNOWNS.md`. Use a global ledger only when the user explicitly configured one.

## Phase routing

| Phase | Role / owner |
|---|---|
| Intake, decompose, branch, ship, merge, close-out | orchestrator |
| Dependency scan | `scout` |
| Spec, grill, plan | `author` |
| Implement, fix | `worker` |
| Drift, QA, verify, PR review, final verify | `reviewer` |
| In-flow review | ship output; otherwise `reviewer` inside the ship phase |
| Doc-sync | `reviewer` audits; `worker` applies only unambiguous fixes |

This table is exhaustive. Phase files provide prompts and evidence rules, not alternate model assignments.
