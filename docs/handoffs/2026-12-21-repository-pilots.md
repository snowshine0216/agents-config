# Handoff · Two real-repository pilots for the trust-loop gate

Written 21 December 2026, after PR #16 merged. Updated the same day: Tutor slices 1-3 are done (report-only, local) and the pilots now use pin `0efeb28`. The Python pilot has not started.

## Active work

- **Goal and accepted scope:** prove the shared gate is portable by binding it in two real repositories with different stacks: **Tutor** (TypeScript, npm + Vitest + Playwright) and **one Python repository**. Each pilot runs the shared `plan / run / verify` CLI against its own `.trust-loop/adapter.json`. The pilots start in report-only mode. A pilot becomes a blocking gate only after independent review and the owner's approval. Until both pass, cross-project portability stays **UNPROVEN** (`docs/trust-loop-1a.md`, "Plan items not done").
- **Why it was skipped:** on 20 December the owner activated the gate for `~/.agents` directly without pilots. That decision covers `~/.agents` only. It does not activate a gate in any other repository.
- **Spec links:**
  - Tutor checkout `tasks/plan-global-verification.md`, "Pin the tested version" (pilots required before claiming portability).
  - `tasks/plan-project-onboarding.md`, sections 1 to 5 (procedure, the Python orders example and completion criteria).
  - Both files are **untracked** in the walleye worktree (`fix/t105-reading-worksheet`). Commit them on a Tutor docs branch first so the pilot can link to them.
- **Integration branch and current commit:** agents-config `origin/main` at `7e4e42c`. **Pilots use pin `0efeb28`** (`0efeb28059dc6999460f26a452ff970c169a6144`, after #29-#33): bundle sha256 `6a4971bc209f13772d637b54b8f961b1840da0d4750dcebad97c7d8f94cc2723`. The clean rerun passed 214 tests with 0 failed and 0 skipped, with a throwaway `HOME`. Evidence is in `~/Work/agent/trust-loop-1a-pin/0efeb28/`. Earlier pins: `b25749e`, `ebd61cb`. The earlier pin `37d3b33` predates `f6c9769` (rule verdict changes) and `b3de043`.
- **Tickets:** none are open. Proposed: P1 Tutor, P2 Python repository, P0 shared result translator (below). Owner: unassigned.
- **Owned worktrees:** `~/Work/agent/tutor-pilot` (Tutor, branch `chore/trust-loop-pilot`, HEAD `0c70675`, local only, never pushed). Control scripts: `~/Work/agent/tutor-pilot-controls/run-s{2,3,4}.sh`. The Python pilot has none yet. Both candidate Python repositories have uncommitted changes on `main`, so every pilot must work in a fresh worktree on its own branch.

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

### Done

- **P0 · Translator and shared tools** are merged and pinned at `0efeb28`: `junit-check` (Playwright `<error>` is `assertion` unless environmental, #31), `exit-check` (#27), `stryker-check` (#32) and the crash filter for safeguard proof (#33).
  - `stryker-check` gives one score row against `thresholds.break`. For `safeguard` behaviors it emits `faults`: killed mutants that the behavior's own declared tests killed. It needs `--disableBail` (on Tutor the override test got 3 kills without it, 69 with it).
  - A mutant killed by a runtime crash no longer counts as safeguard proof. This is an approximation, because Stryker records one `statusReason` per mutant.
- **P1 · Tutor slices 1-3** (report-only, local). Worktree `~/Work/agent/tutor-pilot`, branch `chore/trust-loop-pilot`, HEAD `0c70675` (vendors pin `0efeb28`). The real base is Tutor `origin/main`; `trunk` is stale.
  - Slice 1: calculator behaviors, unit and static baselines.
  - Slice 2: `trust:unit` runs all four workspaces in one Vitest run (2149 cases, about 17 s). `trust:browser` runs all 36 Playwright journeys (about 3 min) and installs ffmpeg into git-ignored `qa/runs/trust-loop/ms-playwright`. Capability `web-ui` (`web/src/**`) binds both J1 journeys by exact title.
  - Slice 3: the calculator has boundary `critical-invariant`, and `calculator.overrides-model` is a `safeguard`. `trust:mutation` runs Stryker on `shared` (about 21 s).
  - Controls on the pin: good PASS (68 fault variants); hollow test and hollow-nocall UNPROVEN (2); below-break (score 73.11 against break 85) FAIL; calculator defect FAIL; browser defect FAIL (7 journeys, all `assertion`); backend-only PASS with no browser obligation; skipped J1 FAIL (Tutor's feature-map test) or UNPROVEN (map refreshed).
  - Evidence: `~/Work/qa-runs/2026-12-21-tutor-trust-pilot/SUMMARY.md` (Slice 2, Slice 3, Re-pin 0efeb28).
- **Findings to carry forward:**
  - Tutor's `qa/src/grade-files.test.ts` ("authenticates external hosted grade...") times out at 5000 ms intermittently (twice in slice 3). It is a Tutor flaky test, outside the pilot.
  - `--grep J1` also matches J10 to J18, so bindings use exact titles.
  - The browser class runs all 36 journeys even when one capability changed.

### Remaining work, in order

Each step's pass condition is a yes/no question.

1. **Orient.** `git -C ~/Work/agent/tutor-pilot status -sb` and `git -C ~/Work/agent/tutor-pilot log --oneline -4`. Pass: yes if the branch is `chore/trust-loop-pilot` at `0c70675` and the tree is clean.
2. **Tutor CI job** in the pilot branch, using the pinned bundle at `~/Work/agent/trust-loop-1a-pin/0efeb28/` with a throwaway `HOME` and no hooks. Pass: yes if dropping a witness, replaying an old report and running an empty suite each prevent a verified result.
3. **Independent review** of the Tutor pilot: a fresh read-only reviewer bound to the exact pilot commit runs the onboarding section 5 checklist. Without one the result is UNPROVEN.
4. **Owner approval** before the gate is blocking. Then add it to Tutor `npm run verify`.
5. **Stryker for `backend` and `qa`.** Add configs, wire them into `trust:mutation`, and rerun `~/Work/agent/tutor-pilot-controls/run-s3.sh` and `run-s4.sh` (`CONTROLS="good below-break"` limits the list). Pass: yes if good is PASS and below-break is FAIL with all three workspaces in the score.
6. **Per-journey browser selection** (optional): run only the journeys bound to the changed capability. Pass: yes if `run-s2.sh` gives the same verdicts and `browser-defect` still fails.
7. **Report Tutor's flaky `grade-files` test** to the owner (a Tutor issue or a ledger row; no fix inside the pilot).
8. **P2 · `agent-eval-lab`, report-only** (fresh worktree off its `main`; leave its 5 uncommitted changes alone). Add a thin `Makefile` (`test`, `check`) wrapping `uv run pytest --junitxml` plus `junit-check`, and an adapter. Start with the decoder example from onboarding "When a required test is missing". Pass: yes if the same six shared rules give the same verdicts as in the fixtures, and renaming modules or targets needs only adapter edits.
9. **Owner decision** for each pilot: make the gate blocking (Tutor `npm run verify`; the Python repository's CI as a required check). Then mark portability MET in `docs/trust-loop-1a.md`.

**Environment and account facts:**
- Use `gh auth switch --user snowshine0216` for all three repositories, and unset `GH_TOKEN`/`GITHUB_TOKEN` for `gh` calls.
- Node 24 is required. Python repositories use `uv`.
- No secrets are needed for report-only runs. Tutor provider keys stay in `backend/.env` and the pilot never calls live providers.

Next: `git -C ~/Work/agent/tutor-pilot status -sb && git -C ~/Work/agent/tutor-pilot log --oneline -4`
