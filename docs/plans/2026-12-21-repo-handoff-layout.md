# Plan · Keep repo work in the repo, and write dated handoffs under `docs/handoffs/`

Status: **implemented 21 December 2026.** Live rules now keep repo work in the repo and write dated handoffs under `docs/handoffs/`. Backup of the previous home files: `~/Archive/repo-handoff-layout/2026-12-21T152200`. Shipping to `main` was authorized later the same day.

This session started in the Tutor checkout `walleye`. That repo already has `tasks/plan.md` for 喵老师 v1, so this plan lives in `~/.agents`, which owns the shared rules.

## Decisions already accepted

| Topic | Choice |
|---|---|
| Handoff folder | `<repo>/docs/handoffs/` (plural), matching `~/.agents`, `qa-skills`, and `investment-desk` |
| Filename | `YYYY-MM-DDTHHMMSS-<slug>.md` |
| Existing files | Rules only. Leave `HANDOFF.md`, `tasks/handoff-*.md`, and historical `~/Work/...` citations where they are |
| `~/Work` | Repo work stays in the repo. `~/Work` remains only for non-repo machine scratch |

## Overview

`~/AGENTS.md` and `~/.agents/AGENTS.md` currently send agent scratch and QA runs to `~/Work`. Session rules still say to write a root `HANDOFF.md`. Those two habits scatter repo state outside the checkout, which is hard to inspect. After this change, a repo session writes handoffs, plans, evidence, and owned worktrees inside that repo. `~/Work` stays available for machine scratch that does not belong to a repo.

## Current live rules (instruction sources)

These files tell agents where to put work. Codex `~/.codex/AGENTS.md` and Gemini `~/.gemini/GEMINI.md` are symlinks to `~/.agents/AGENTS.md`.

| File | Current instruction |
|---|---|
| `~/AGENTS.md` | QA / ticket runs → `~/Work/qa-runs/<ticket-or-date>/`; agent scratch → `~/Work/agent/` |
| `~/Work/README.md` | Same layout, plus “Agent / bot scratch → `~/Work/agent/`” |
| `~/.agents/AGENTS.md` §4.4 | Follow `~/AGENTS.md`: scratch in `~/Work/agent/`, QA runs in `~/Work/qa-runs/` |
| `~/.agents/docs/engineering.md` | Keep state in `HANDOFF.md`; write a handoff from the template |
| `~/.claude/CLAUDE.md` | At ~70% context or a pause, write `HANDOFF.md` |
| `~/.claude/PLAYBOOK.md` | Record pause state in the handoff template; no path |
| Daybook `CLAUDE.md` / `AGENTS.md` | Resume from root `HANDOFF.md` |
| Tutor `HANDOFF.md` and `tasks/handoff-*.md` | Live resume files at root and under `tasks/` |

`~/.agents/docs/agents/rule-inventory.json` pins the markers `~/AGENTS.md`, `~/Work/agent/`, and `HANDOFF.md`. `tests/trust-loop/context-budget.test.mjs` fails if those markers disappear from their declared homes. `~/.agents/AGENTS.md` is 5,343 bytes; the budget is 6,800.

Leave historical citations in place, including `~/.agents/docs/trust-loop-1a.md`, `~/.agents/docs/handoffs/2026-12-21-repository-pilots.md`, Tutor `docs/qa/*`, and Daybook verdicts. Those paths record where evidence actually lived.

## Target layout

For work that belongs to a git repo:

| Kind | Path |
|---|---|
| Handoff | `<repo>/docs/handoffs/YYYY-MM-DDTHHMMSS-<slug>.md` |
| Plans and task lists | The repo’s existing `tasks/` or `docs/plans/` convention |
| QA / verify evidence | The repo’s existing run directory (`qa/runs/`, `verification/runs/`, or the adapter output dir) |
| Owned extra worktree | `<repo>/.worktrees/<name>/`, gitignored |
| Resume | Newest file in `docs/handoffs/`; if none, a legacy root `HANDOFF.md` if present |

For work that does not belong to a repo:

| Kind | Path |
|---|---|
| Machine scratch | `~/Work/agent/` |
| Non-repo QA / ticket runs | `~/Work/qa-runs/<ticket-or-date>/` |
| Helpers | `~/Tools/` |
| Cold storage | `~/Archive/` |
| Git clones | `~/Documents/Repository/` |

Keep the ban on new top-level home folders.

## Architecture decisions

- Canonical shared text stays in `~/.agents/AGENTS.md`. Home placement stays in `~/AGENTS.md`. Client copies that are symlinks need no separate edit.
- Put the handoff path in `docs/engineering.md` and `~/.claude/CLAUDE.md`, because those files already own the pause/handoff rule.
- Update inventory markers in the same change as the prose, or `context-budget.test.mjs` fails.
- Keep `~/.agents/AGENTS.md` inside the 6,800-byte budget. Prefer a short core sentence and the detail in `~/AGENTS.md` plus `docs/engineering.md`.
- Do not move existing handoff files in this change.
- Do not rewrite historical evidence paths.
- Work on a `~/.agents` branch. `~/AGENTS.md`, `~/Work/README.md`, and `~/.claude/CLAUDE.md` are home files, not part of that git tree; edit them in the same change set and record the backup path.

## Task list

### Phase 1: Lock the rule text

- [x] Task 1: Rewrite home placement in `~/AGENTS.md` and `~/Work/README.md`
- [x] Task 2: Rewrite the shared workspace and handoff rules in `~/.agents` and `~/.claude/CLAUDE.md`
- [x] Task 3: Update inventory markers and Daybook resume pointers

### Checkpoint: Rule text

- [x] Live instruction files no longer require repo handoffs at `HANDOFF.md` or repo work under `~/Work`
- [x] `node --test tests/trust-loop/context-budget.test.mjs` passes in `~/.agents`
- [x] Review with human before any commit

### Phase 2: Verify and close

- [x] Task 4: Grep remaining live references and run `~/.agents` unit checks

### Checkpoint: Complete

- [x] All acceptance criteria met
- [x] Ready for review

## Task 1: Rewrite home placement

**Description:** Change `~/AGENTS.md` and `~/Work/README.md` so repo work is directed into the repo, and `~/Work` is only non-repo machine scratch.

**Acceptance criteria:**
- [ ] `~/AGENTS.md` says repo handoffs go to `<repo>/docs/handoffs/YYYY-MM-DDTHHMMSS-<slug>.md`
- [ ] `~/AGENTS.md` says repo QA evidence, plans, and owned worktrees stay in the repo
- [ ] `~/Work/README.md` matches that split
- [ ] The ban on new top-level home folders remains

**Verification:**
- [ ] Manual check: read both files and confirm the table above
- [ ] `rg -n 'docs/handoffs|~/Work' ~/AGENTS.md ~/Work/README.md`

**Dependencies:** None

**Files likely touched:**
- `~/AGENTS.md`
- `~/Work/README.md`

**Estimated scope:** Small

## Task 2: Rewrite shared workspace and handoff rules

**Description:** Replace the `~/Work/agent` workspace sentence and the root `HANDOFF.md` pause rule with the repo-local paths. Keep the core file inside the byte budget.

**Acceptance criteria:**
- [ ] `~/.agents/AGENTS.md` no longer sends repo scratch or repo QA runs to `~/Work`
- [ ] `~/.agents/docs/engineering.md` tells agents to write `<repo>/docs/handoffs/YYYY-MM-DDTHHMMSS-<slug>.md`
- [ ] `~/.claude/CLAUDE.md` uses the same handoff path
- [ ] `~/.agents/AGENTS.md` stays ≤ 6,800 bytes
- [ ] Codex and Gemini pick up the change through their existing symlinks

**Verification:**
- [ ] `wc -c ~/.agents/AGENTS.md`
- [ ] `readlink ~/.codex/AGENTS.md ~/.gemini/GEMINI.md`
- [ ] Manual check: `~/.claude/CLAUDE.md` pause line names `docs/handoffs/`

**Dependencies:** Task 1

**Files likely touched:**
- `~/.agents/AGENTS.md`
- `~/.agents/docs/engineering.md`
- `~/.claude/CLAUDE.md`
- `~/.claude/PLAYBOOK.md` (path only, if the pause note still omits it)

**Estimated scope:** Medium

## Task 3: Update inventory markers and Daybook resume pointers

**Description:** Keep the executable inventory aligned with the new markers, and point Daybook session start at `docs/handoffs/` while still allowing a legacy root `HANDOFF.md`.

**Acceptance criteria:**
- [ ] `rule-inventory.json` markers exist in their declared homes
- [ ] Claude/Codex line-classification markers match the new text
- [ ] Daybook `CLAUDE.md` and `AGENTS.md` resume from the newest `docs/handoffs/` file, then legacy `HANDOFF.md`
- [ ] Existing Daybook `HANDOFF.md` is left in place

**Verification:**
- [ ] `node --test tests/trust-loop/context-budget.test.mjs` in `~/.agents`
- [ ] Manual check: Daybook session-start lines

**Dependencies:** Task 2

**Files likely touched:**
- `~/.agents/docs/agents/rule-inventory.json`
- `~/.agents/docs/agents/claude-line-classification.json`
- `~/.agents/docs/agents/codex-line-classification.json`
- `~/Documents/Repository/daybook-planner/CLAUDE.md`
- `~/Documents/Repository/daybook-planner/AGENTS.md`

**Estimated scope:** Medium

## Task 4: Grep remaining live references and run unit checks

**Description:** Confirm that live instruction files no longer require the old locations, while historical reports may still cite old paths.

**Acceptance criteria:**
- [ ] Live instruction files listed in this plan no longer say “write `HANDOFF.md`” or “repo work goes in `~/Work/agent/`”
- [ ] Historical reports were left unchanged
- [ ] `make -C ~/.agents unit` passes

**Verification:**
- [ ] `rg` over the live instruction set in this plan
- [ ] `make -C ~/.agents unit`

**Dependencies:** Tasks 1–3

**Files likely touched:** none beyond Tasks 1–3, unless the grep finds another live instruction file

**Estimated scope:** Small

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Core `AGENTS.md` exceeds 6,800 bytes | High | Keep the core sentence short; put the table in `~/AGENTS.md` |
| Inventory markers drift from prose | High | Edit markers in the same task as the prose; run `context-budget.test.mjs` |
| Agents keep writing root `HANDOFF.md` from habit or Daybook docs | Med | Update Daybook resume lines; allow legacy read fallback |
| Worktrees inside the repo pollute `git status` | Med | Require `.worktrees/` and a gitignore line in repos that create them |
| Editing `~/.agents` on `main` | High | Create a branch before any `~/.agents` edit |

## Open questions

None remaining for the four choices above. Implementation and ship to `main` were later authorized.

## Out of scope

- Moving existing `HANDOFF.md` or `tasks/handoff-*.md` files
- Rewriting historical `~/Work/...` evidence citations
- Deleting `~/Work`
- Changing Tutor product code
- Home files `~/AGENTS.md`, `~/Work/README.md`, `~/.claude/CLAUDE.md` and `~/.claude/PLAYBOOK.md` stay outside git
