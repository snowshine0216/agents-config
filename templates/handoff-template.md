<!-- Copy to `git rev-parse --show-toplevel` as HANDOFF.md — the worktree's own root when in a
     worktree, never the main repo's root. New session: "continue from HANDOFF.md". -->

# Handoff

## Goal
<!-- 1-2 lines: what this work is trying to achieve. -->

## Stage status
<!-- Multi-stage work only (written by /stage-done); delete for single-stage work.
     The next stage's Milestone must be copied VERBATIM from the plan — paraphrasing it
     is how scope drifts between stages. -->
- Plan: `docs/plans/<date>-<slug>.md`
- Just closed: **Stage N — <name>** (PR #123, squashed into `<integration>` as `abc1234`)
- Next: **Stage N+1 — <name>**
  - Milestone: "<verbatim from the plan>"
- Remaining after that: Stage N+2 — <name>
- Integration branch: `<integration>` (worktree kept at `<abs path>`)

## Branch + PR
- Branch: `feature/xxx`
- PR: #123 (link) — draft/open/none

## Environment & ports
<!-- How to bring it up: env name, services, ports, required env vars/secrets, seed data. -->
- App: http://localhost:3000
- API: http://localhost:8080
- DB: postgres on 5432 (docker compose up db)

## Done (with evidence)
<!-- Only check items you have verified. Cite the proof: test output, screenshot path, commit sha. -->
- [ ] <thing> — evidence: `npm test` green (42 passing) / commit abc1234

## Remaining (ordered)
<!-- Ordered so the next agent can start at the top. -->
- [ ] <next task>
- [ ] <task after that>

## Deviations
<!-- Where implementation diverged from the approved plan and why. Log each deviation
     when it happens (conservative option chosen unless noted), not retroactively. -->
-

## Awaiting human confirmation
<!-- Eyeball checks that never got a clean yes, and coverage gaps found at the stage gate.
     Write `- none` rather than deleting the section — an absent section reads as an oversight.
     Each entry: what it was, why it's unresolved, and how to settle it. -->
- none

## Gotchas & landmines
<!-- Non-obvious traps: flaky test, load-bearing hack, config that must not change, order dependencies. -->
-

## Next command to run
<!-- The literal command to paste first. -->
```
npm run dev
```
