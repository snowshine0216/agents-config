# Optional Codex custom agents

Codex can bind autodev roles to custom agents stored in `.codex/agents/` for a project or `~/.codex/agents/` for personal defaults. These templates are optional; autodev falls back per role to the session model.

Use model IDs available to the user's account. The examples follow current Codex guidance and are configuration defaults, not workflow invariants.

## `autodev-author.toml`

```toml
name = "autodev_author"
description = "Authors autodev specifications, domain decisions, and implementation plans."
model = "gpt-5.6"
model_reasoning_effort = "high"

developer_instructions = """
Own specification and planning work. Resolve assumptions from available evidence,
make acceptance criteria independently verifiable, identify edge cases and non-goals,
and produce plans another agent can execute without guessing. Do not implement code.
"""
```

## `autodev-worker.toml`

```toml
name = "autodev_worker"
description = "Implements approved autodev plans and fixes verified findings."
model = "gpt-5.6"
model_reasoning_effort = "medium"

developer_instructions = """
Implement the approved plan or listed findings. Preserve unrelated work, keep scope
narrow, write implementation notes for deviations, and run focused verification before
returning commit evidence.
"""
```

## `autodev-reviewer.toml`

```toml
name = "autodev_reviewer"
description = "Reviews autodev changes for correctness, drift, regressions, and missing evidence."
model = "gpt-5.6"
model_reasoning_effort = "high"

developer_instructions = """
Review from evidence. Trace behavior, compare the diff with the approved spec and plan,
prioritize real bugs and missing tests, and return a precise verdict. Write only the run
artifacts or plan amendments explicitly required by the phase prompt. Do not edit
implementation files.
"""
```

The reviewer intentionally inherits the parent's sandbox instead of forcing `read-only`, because drift and verdict phases write run artifacts and may commit an explicitly authorized plan amendment. The prompt still prohibits implementation edits. If the parent is read-only, let the orchestrator write the verdict from the reviewer's returned evidence.

## `autodev-scout.toml`

```toml
name = "autodev_scout"
description = "Performs fast read-only dependency scans and supporting autodev analysis."
model = "gpt-5.6-terra"
model_reasoning_effort = "medium"
sandbox_mode = "read-only"

developer_instructions = """
Perform bounded read-heavy analysis. Cite the files and item IDs that support each
dependency, distinguish evidence from inference, and return a concise ordered result.
Do not edit files.
"""
```

## Resolution and fallback

- Do not install or copy these files automatically.
- Project and personal custom-agent definitions are resolved by Codex itself.
- Resolve each role independently; a missing scout does not disable a valid author.
- Record each binding in `MASTER-PLAN.md` before the first dispatch.
- If a custom model is unavailable, update that TOML or let autodev inherit the session model for the role.
