# Autodev dual-runtime implementation plan

Design: `docs/superpowers/specs/2026-07-14-autodev-dual-runtime-design.md`

## 1. Add runtime adapters

- Create `references/runtime.md` with deterministic runtime selection, explicit override precedence, generic fallback, role resolution, and durable recording format.
- Create `references/codex-agents.md` with four optional Codex custom-agent templates and installation guidance.
- Validate that every template includes `name`, `description`, and `developer_instructions`.

## 2. Convert the core contract

- Replace provider model names with `author`, `worker`, `reviewer`, and `scout` roles.
- Make runtime task APIs optional mirrors of the on-disk `PROGRESS.md` state.
- Replace Claude-only instruction, ledger, branch, and skill-invocation assumptions.
- Keep phase order, artifacts, protected-branch behavior, and merge gates intact.

## 3. Migrate phase references

- Replace `Agent(model=...)` examples with provider-neutral dispatch blocks containing `role=`.
- Replace runtime-specific skill calls with canonical-skill-plus-fallback language.
- Route every phase according to the design matrix.
- Make ship own both ship and in-flow review artifacts.
- Remove the separate review task and require a reviewer fallback inside ship when needed.
- Replace skipped PR-review PASS with a real reviewer fallback.

## 4. Normalize portability details

- Use `AGENTS.md` plus `CLAUDE.md` as applicable instruction sources.
- Use `autodev/` branch prefixes.
- Store the default unknowns ledger inside the run directory.
- Remove the hard dependency on `claude-in-chrome`.
- Keep historical planning documents unchanged.

## 5. Validate

- Search active instructions for prohibited universal Claude call shapes and hardcoded Claude paths.
- Confirm every dispatch maps to one of the four roles.
- Confirm every required artifact remains in phase and merge gates.
- Walk through Claude, Codex full/partial/no-agent, generic, missing ship, missing code-review, and missing browser scenarios.
- Report any intentionally retained provider names as adapter-only references.
