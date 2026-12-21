# Handoff · Two real-repository pilots for the trust-loop gate

Written 21 December 2026, after PR #16 merged (`~/.agents` `main` = `ebd61cb`). Nothing in this handoff has started.

## Active work

- **Goal and accepted scope:** prove the shared gate is portable by binding it in two real repositories with different stacks: **Tutor** (TypeScript, npm + Vitest + Playwright) and **one Python repository**. Each pilot runs the shared `plan / run / verify` CLI against its own `.trust-loop/adapter.json`. The pilots start in report-only mode. A pilot becomes a blocking gate only after independent review and the owner's approval. Until both pass, cross-project portability stays **UNPROVEN** (`docs/trust-loop-1a.md`, "Plan items not done").
- **Why it was skipped:** on 20 December the owner activated the gate for `~/.agents` directly without pilots. That decision covers `~/.agents` only. It does not activate a gate in any other repository.
- **Spec links:**
  - Tutor checkout `tasks/plan-global-verification.md`, "Pin the tested version" (pilots required before claiming portability).
  - `tasks/plan-project-onboarding.md`, sections 1 to 5 (procedure, the Python orders example and completion criteria).
  - Both files are **untracked** in the walleye worktree (`fix/t105-reading-worksheet`). Commit them on a Tutor docs branch first so the pilot can link to them.
- **Integration branch and current commit:** `~/.agents` `main` at `ebd61cb`. **Pilots use pin `ebd61cb`** (21 December): bundle sha256 `767749dc0f2ec066edf68acccaae5cf7a56eaa88a38f4b16a7663d34477304e0`. The clean rerun passed 157 tests with 0 failed and 0 skipped. Evidence is in `~/Work/agent/trust-loop-1a-pin/ebd61cb/`. The earlier pin `37d3b33` predates `f6c9769` (rule verdict changes) and `b3de043`.
- **Tickets:** none are open. Proposed: P1 Tutor, P2 Python repository, P0 shared result translator (below). Owner: unassigned.
- **Owned worktrees:** none yet. Both candidate Python repositories have uncommitted changes on `main`, so every pilot must work in a fresh worktree on its own branch.

## Evidence and decisions

- **Shared mechanism, proven in fixtures only:**
  - 17 portability controls pass identically on an npm fixture and a Make fixture.
  - The clean bundle rerun at `37d3b33` passed 152 tests with 1 skipped. Full suite on `main` after the merge: 160 of 160 passed on 21 December.
  - The `~/.agents` gate itself returns PASS against `037f6df`.
- **Decisions already made:**
  - Shared rules own the risk-to-check decision. The adapter supplies only paths, boundaries, behaviors, cases and command mappings.
  - Command values are **npm script names or Make targets only**; nothing else runs (README, "Adapter format").
  - CI uses the pinned bundle and never `~/.agents`.
  - Tutor keeps `CLAUDE.md` canonical, because the review CLI extracts its Non-negotiables section.
  - No live spend in Tutor (`ALLOW_SPEND` needs the parent's budget).
- **Known gaps found while preparing this handoff:**
  1. **No result translator for Vitest or pytest.** The runner accepts only `trust-loop/check-v1` envelopes. Today only `node-check.mjs` and `node-reporter.mjs` produce them, and only for `node --test`. Both pilots need one. Proposal (P0, in `~/.agents` first, because new portable checks go through 1A): `junit-check.mjs` converts JUnit XML into check-v1. JUnit XML comes from `vitest --reporter=junit` and `pytest --junitxml`. Map skipped cases to `skipped:true` and setup errors to `failure.kind:"setup"`. Fixture tests must cover pass, fail, skip, error, an empty suite and a missing file.
  2. **Python repositories have no `Makefile`.** The adapter can only call Make targets, so the pilot adds a thin `Makefile` (`test`, `check`, and later `property`/`fuzz`) wrapping `uv run pytest … --junitxml` plus the translator.
  3. **`bootstrap.mjs` does not write adapters.** It proposes `CLAUDE.md`/`AGENTS.md`/skill skeletons only (onboarding plan, step 1). The first adapter in each repository is written by hand and reviewed.
  4. **No required status check exists** on `snowshine0216/agents-config` `main` (a GitHub setting, owner only). This is independent of the pilots but needed for "CI rejects" claims.
- **Pilot 2: `agent-eval-lab`** (owner decision, 21 December). Candidates considered:

| Repository | Stack and state | Fit |
|---|---|---|
| `~/Documents/Repository/agent-eval-lab` (`snowshine0216/agent-eval-lab`) | Python, `uv`, `tests/`, CI `ci.yml`, has `FACTS.md`; 5 uncommitted changes on `main`; last commit 2 July | **Recommended.** Small, pure Python, existing CI; low blast radius |
| `~/Documents/Repository/investment-desk` (`snowshine0216/investment-desk`) | Python, `uv`, large test tree, CI `ci.yml` + `software-proof.yml`; 4 uncommitted changes; last commit 8 December | Stronger proof (an existing verification workflow to reconcile), but larger and in active use |

## Resume

**Remaining work, in dependency order.** Each step's pass condition is a yes/no question.

1. **P0 · Translator: built 21 December** (`scripts/trust-loop/junit-check.mjs`, branch `feat/junit-check`). Re-pin after it merges, before P1. Original requirements:
   - Build `junit-check.mjs` with fixtures, red first.
   - Pass: yes if the full suite passes and the translator rejects a JUnit file with zero cases, a skipped required case and a missing file.
2. **P1 · Tutor, report-only: slice 1 done 21 December.** The worktree is `~/Work/agent/tutor-pilot`, branch `chore/trust-loop-pilot`, local only. The real base is Tutor `origin/main`; `trunk` is stale.
   - Done: the calculator behaviors and the unit/static baselines, with tools vendored from pin `b25749e`. All 5 controls gave the expected verdicts; evidence is in `~/Work/qa-runs/2026-12-21-tutor-trust-pilot/`.
   - Remaining: unit for all workspaces, mutation (needs a Stryker translator), a browser journey (Playwright JUnit through `junit-check`), CI and independent review.
   - Also built for both pilots: `exit-check.mjs` (#27) for `static`.
   - Original steps:
   - Run `bootstrap.mjs --repo . --dry-run` and `doctor.mjs --repo .`.
   - Write `.trust-loop/adapter.json` covering one visible journey and one expensive failure (onboarding step 3.1). Use `shared/src/verify.ts` as a `critical-invariant` + `typed` capability with its mutation check.
   - Map `unit` to an npm script that runs Vitest with the JUnit reporter and the translator.
   - Run `plan/run/verify` against `origin/trunk`, but do not wire it into `npm run verify` yet.
   - Pass: yes if a deliberate defect in `verify.ts` gives exit 1, and removing that case from both the plan and the evidence gives exit 2.
3. **P2 · `agent-eval-lab`, report-only** (fresh worktree off its `main`; leave its 5 uncommitted changes alone).
   - Add the same thin `Makefile` and adapter. Start with the decoder example from onboarding "When a required test is missing".
   - Pass: yes if the same six shared rules give the same verdicts as in the fixtures, and renaming modules or targets needs only adapter edits (the porting test).
4. **CI in both pilots:** a job uses the pinned bundle with a throwaway `HOME` and no hooks.
   - Pass: yes if dropping a witness, replaying an old report and running an empty suite each prevent a verified result.
5. **Independent review:**
   - A fresh read-only reviewer bound to each pilot's exact commit runs the onboarding section 5 checklist. Without one, the result is UNPROVEN.
6. **Owner decision:**
   - Make each pilot's gate blocking: add it to Tutor `npm run verify` and the Python repository's CI as required checks.
   - Then mark portability MET in `docs/trust-loop-1a.md`.

**Environment and account facts:**
- Use `gh auth switch --user snowshine0216` for all three repositories, and unset `GH_TOKEN`/`GITHUB_TOKEN` for `gh` calls.
- Node 24 is required. Python repositories use `uv`.
- No secrets are needed for report-only runs. Tutor provider keys stay in `backend/.env` and the pilot never calls live providers.

**Exact next action:**
- Agent: start P0 on a new `~/.agents` branch (`git -C ~/.agents worktree add ~/Work/agent/trust-loop-junit -b feat/junit-check origin/main`).
