---
name: handoff
description: Write or refresh a tracked docs/handoffs/<date>-<purpose>.md so work can resume in a later session with zero prior context, and so it survives after the branch merges and the worktree is deleted. Use when the user says "/handoff", "write a handoff", ends a session with work remaining, or context is about to run out.
---

Write (or refresh) a handoff document so a fresh session — or another agent — can pick this work
up cold. Handoffs are **tracked files**, not scratch state: they live in `docs/handoffs/`, get
committed alongside the work they describe, and survive after the branch merges and any worktree
that produced them is deleted.

## Where to write it

Resolve the current checkout's root with git — never by pattern-matching the path:

```bash
git -C "<dir where the work is happening>" rev-parse --show-toplevel
```

Inside a worktree this returns the **worktree's own root**; in a normal checkout it returns the
repo root. Write to:

```
<that root>/docs/handoffs/<date>-<purpose>.md
```

- `<date>` is today's date, `YYYY-MM-DD`.
- `<purpose>` is a short kebab-case slug for the workstream — the skill/feature name, plus a facet
  when the same workstream spans multiple sessions (e.g. `run-trace-s0`, `run-trace-s1-s2`,
  `bcin-8194-improvement-fixes`, `library-language-users`).
- Create `docs/handoffs/` if it doesn't exist yet — every repo starts with none.
- Worktrees are **not** always under a predictable path — they can live anywhere. Do not infer
  "am I in a worktree" from the path; `git rev-parse --show-toplevel` is the only check needed.
  Resolve from the directory the work actually happened in, not wherever the shell drifted to.
- Because the file lives inside the current checkout, it travels with that checkout's branch: a
  handoff written in a worktree merges into the target branch's `docs/handoffs/` when the PR
  lands, same as any other tracked file. Nothing needs to be copied or re-homed after merge.
- If a handoff already exists for the same date+purpose (refreshing mid-session), overwrite it in
  place — don't create a near-duplicate. A new date or a new purpose gets a new file; handoffs
  accumulate as a history of a repo's work, not a single mutable pointer.

## What to gather before writing

- **Goal** — 1-2 lines: what this work is trying to achieve. Link the spec/plan doc it follows,
  if one exists.
- **Branch + PR** — current branch (`git branch --show-current`) and PR status if one exists
  (e.g. `gh pr view --json url,state`). State "none yet" honestly if there is no PR.
- **Environment** — whatever the next session needs to bring the work up: env vars, services,
  ports, how to run the tests.
- **Done (with evidence)** — only check off items verified this session (test output, commit sha,
  screenshot path). Never check off something you believe is done but haven't confirmed.
- **Remaining (ordered)** — ordered so the next agent can start at the top without re-deriving
  sequencing.
- **Deviations** — anywhere implementation diverged from an approved plan, and why. Log deviations
  as they happen, not retroactively.
- **Gotchas & landmines** — non-obvious traps: flaky tests, load-bearing hacks, config that must
  not change, ordering dependencies, fixtures that must never be edited or regenerated.
- **Next command to run** — the literal command to paste first in the next session.

## Stage-mode handoffs

When the work is multi-stage, `~/.claude/skills/stage-done/` drives this skill at step 6 of every
stage transition. Those handoffs carry two extra sections from the template:

- **`## Stage status`** — plan path, the stage just closed (with its merge SHA), the next stage
  and its **verbatim** milestone, and the integration branch + kept worktree path.
- **`## Awaiting human confirmation`** — eyeball checks that never got a clean yes, plus any
  coverage gaps found at the gate. Write `- none` rather than omitting it.

The `<purpose>` slug stays **stable across all stages of one workstream**, so each transition
overwrites the same file and the workstream reads as one document rather than a pile of
near-duplicates. A new workstream gets a new slug.

## Template

Use `~/.claude/templates/handoff-template.md` for the section structure (Goal / Stage status /
Branch + PR / Environment & ports / Done / Remaining / Deviations / Awaiting human confirmation /
Gotchas / Next command to run). That
template's own top comment and `# Handoff` heading describe the old `HANDOFF.md`-at-worktree-root
convention — ignore those two lines and use the destination and heading from this skill instead:
write to the path in "Where to write it" above, and title the document `# Handoff — <purpose>` in
plain human-readable form (e.g. `# Handoff — run-trace S0` for a file named
`2026-07-27-run-trace-s0.md`).

## After writing

State the full path you wrote to, and stage it (`git add docs/handoffs/<file>`) alongside the
work it documents — commit it in the same commit as the code when that fits naturally, or as its
own commit otherwise. A handoff is a deliverable, not a scratch note: don't leave it untracked at
the end of a session. When a session starts with "continue", look in `docs/handoffs/` for the
most recent file matching the workstream first.
