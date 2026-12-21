# Plan · Eval workflow phases 2A and 2B

Source: `/Users/snow/orca/workspaces/tutor-app/walleye/tasks/plan-eval-workflow.md`

Owner authorization on 2026-12-21: implement **2A and 2B only** on a non-main branch of `~/.agents`. Zero live spend. No gate activation. No Tutor production work. Phases 2C, 3A, 2D, 3B and 2E stay out of scope.

## Stage policy

| Stage | Decision | Evidence |
|---|---|---|
| quick | optional | `node --test tests/trust-loop/eval-routing.test.mjs tests/trust-loop/eval-suite.test.mjs` |
| full | required | `make test` and `make unit` / `make static` |
| deep | excluded | routing classification; no untrusted-input or concurrency boundary in this slice |
| replay | excluded | no external integration replay in 2A–2B |
| live | pending-authority | no paid probes |
| hosted | pending-authority | no push unless asked |
| release | pending-authority | no merge to `main` |

## Architecture

- Shared router classifies eval requests and selects the `eval` skill. It never falls through to feature implementation.
- Project commands, fixtures and judges stay out of shared routing.
- Upstream Hamel/Shreya skills stay pinned and unchanged. The local `eval` skill is the short entry point.
- `eval` stays hidden from automatic client catalogs. The router names it. Explicit `$eval` still loads it.
- Run and plan modes are read-only apart from run artifacts. Implement mode may write a native offline suite only.

## Tasks

### Task 1: Record the upstream pin and inventory
**Acceptance:** pin `80d5f7b0127c7572ed9e9339937adbfd7240ffeb`, nine skills, license, companion files, permissions, missing capabilities versus this plan.
**Verification:** inventory file exists; sibling reference `error-discovery` → `review-loop.md` is named.

### Task 2: Failing routing fixtures for the four observed misses
**Acceptance:** tests fail on current `main` behavior (`intent: feature`) for `eval`, `eval the SQL generator`, `eval worksheet generation`, `eval AGENTS.md, CLAUDE.md and GEMINI.md`.
**Verification:** focused test command fails for that reason.

### Task 3: Shared eval route and negative controls
**Acceptance:** 4/4 routes select eval; Chinese and `$eval` covered; plan-only writes nothing; JavaScript `eval()`, quoted commands and filenames launch nothing; feature skills stay off.
**Verification:** focused tests pass; existing `tests/trust-loop/routing.test.mjs` still passes.

### Task 4: Short eval entry point
**Acceptance:** `skills/eval/SKILL.md` exists, names the pin, run/plan/implement modes, and loads upstream skills without copying their decision tree.
**Verification:** file on disk; catalog check still passes with `eval` hidden.

### Task 5: Disposable-project implementation test
**Acceptance:** implement mode creates native checks for a known defect and a valid alternative, runs component and journey levels without a model, leaves product behavior unchanged. Plan mode writes nothing.
**Verification:** `tests/trust-loop/eval-suite.test.mjs`.

## Checkpoint
- [ ] `make test` passes
- [ ] `node scripts/trust-loop/routing.mjs --prompt "eval worksheet generation"` returns eval, not feature
- [ ] no live calls, no gate activation
- [ ] independent review of the candidate

## Out of scope
Tutor 3A/3B, instruction experiments, SQL portability claim, judge calibration, skill-creator live trigger probes, client discovery transcripts.
