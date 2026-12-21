# Plan 1A · Global instructions and skills — implementation record

Source plan: Tutor checkout `tasks/plan-global-verification.md` (20 December 2026). Branch `feat/global-verification-1a`, worktree `~/Work/agent/trust-loop-1a`, built on `3ac55a4`: a snapshot of the uncommitted trust-loop sources in `~/.agents` over `20bf647`. The dirty `~/.agents` checkout and every live client file were left untouched.

## Pin

| Field | Value |
|---|---|
| Revision | `0efeb28059dc6999460f26a452ff970c169a6144` (21 December, after #29-#33; earlier pins: `b25749e`, `ebd61cb`, `37d3b33`, `52e67c9`, `81c5be1`; `d30c8c4` failed its rerun, fixed by #26) |
| Bundle | sha256 `6a4971bc209f13772d637b54b8f961b1840da0d4750dcebad97c7d8f94cc2723`; ships no skill files |
| Schemas | `trust-loop/adapter-v1`, `plan-v1`, `run-v1`, `verdict-v1`, `check-v1` |
| CLI | `1.0.0`, digest in `PIN.json` |
| Clean rerun | 214 passed, 0 skipped, 0 failed from the extracted bundle, throwaway `HOME`, no global skills or hooks (Node v24.14.1) |
| Evidence | `~/Work/agent/trust-loop-1a-pin/<revision>/` (`PIN.json`, `test-output.txt`, `fixture-report.json`, bundle) |

This proves the shared mechanism in fixtures only. Real cross-project portability still needs the two repository pilots below.

## Status against the 1A review criteria (updated 20 December 2026, after cutover)

| Criterion | Status | Evidence or gap |
|---|---|---|
| Unmapped decoder triggers classification; once classified, property and fuzz cases are required; planning writes nothing | Mechanism MET; plan-only stop MET live; unprompted test creation UNPROVEN | `obligations.test.mjs`, portability `plan` test; live plan-only probes (Claude, Codex) wrote nothing. No live probe of an agent adding property/fuzz cases unprompted |
| Local verification and CI reject removing a required check from policy and results; restoring passes; rerun adds no duplicates | Local MET; hosted UNPROVEN | Portability control exits 2 on npm and Make. `trust-loop.yml` runs on PR #16; its gate is UNPROVEN until `main` has an adapter. Not a required status check |
| Addy-owned files and references match the pinned source; a one-byte override and an ambiguous duplicate fail | MET | `skill-parity.mjs` + tests; live `make parity`: 27/27 managed skills equal their pinned hashes, none ambiguous, no missing routed skill (`accessibility-engineering` installed at `6d9652e`) |
| Every removed rule has one surviving owner and a passing behavior check; no client permission weakened | MET | `rule-inventory.json` + `context-budget.test.mjs` (53 rules, each in core or a referenced file); `codex-line-classification.json`, `claude-line-classification.json` + `codex-fold.test.mjs`; `retirement.test.mjs`; `contract-parity.test.mjs` |
| Repeat install and restore preserve user changes; per-client discovery, routing and refusal evidence | Claude and Codex MET (one run each); Gemini CLI and Antigravity UNPROVEN | `entry-links.test.mjs`, `install.test.mjs`; offline Codex input probe; live probes in `~/Work/agent/trust-loop-1a-pin/probes/live-20261220/SUMMARY.md` |
| Without Pstack, six rules pass positive and reject negative controls in both fixtures; path or command changes need only adapter edits | MET | 17 portability controls; bundle rerun without skills |
| No new custom skill duplicates a working check; unproven clients listed | MET | No new `SKILL.md`. Unproven: Gemini CLI, Antigravity |

## Cutover, 20 December 2026

- Always-loaded instructions: Claude 7,675 bytes (`CLAUDE.md` 2,467 + core 5,208; was 11,099), Codex 5,208 (was 6,800). Budget 6,800 for the core, enforced by `context-budget.test.mjs`.
- Core `AGENTS.md` holds every non-negotiable; `docs/closure.md` (stage policy, coverage rules, correction ladder, evidence, grading) and `docs/engineering.md` (code, UI, workflow, delegation, knowledge, recurring-regression review) are read on demand when their trigger applies.
- `entry-links.mjs --apply --classification codex=docs/agents/codex-line-classification.json` linked Codex and switched Claude's import; backups and manifest in `~/Archive/agents-pre-1a-20261220/entry-cutover/`. Originals before the Claude trim: `claude-CLAUDE.before-cutover.md`, `codex-AGENTS.before-cutover.md` in the same archive. `~/.claude/AGENTS.md` removed (archived as `claude-AGENTS.md`).
- Shared rules live only in `AGENTS.md`. The retired contract alias is gone.
- `install.mjs` writes the canonical import/pointer and leaves canonical links alone; `doctor.mjs` and `clients.mjs` accept the exact installer pointer block, never a loose phrase. Live doctor: PASS, Claude `import`, Codex `link`.

## Independent review

A fresh read-only reviewer (same model family, not the builder's context) reviewed `3ac55a4..3e10f6b`. It confirmed two bypasses to PASS without evidence (non-ASCII paths dropped every requirement; killed or timed-out checks counted as passing and one command could supply another class's evidence) and five lesser issues. All were fixed in `12f11c2` with failing-first regressions in `tests/trust-loop/review-findings.test.mjs`. A recheck reran the original probes (all FIXED) and found three regressions from the fixes (over-broad prose exemption, whole `.trust-loop/` exempt, unchecked correction attempt status), fixed in `81c5be1`. The recheck of `81c5be1` itself was not run; treat it as self-verified.

## What changed in behavior

- Prompt router: `untrusted-input` requires contract, property and fuzz; no fuzz-for-property fallback; observed failures ("the parser missed a field") route to correction; verify skills are selected only from auto registrations (closes the `benchmark-checklist` / `no-comments` leak).
- New adapter-driven `plan / run / verify` CLI with exit codes 0/1/2 and the six shared rules.
- `install.mjs` no longer writes `~/.agents/AGENTS.md`. New `entry-links.mjs` for the link/import cutover.
- Canonical `AGENTS.md` drafted in this branch (contract merged, pointer removed). The old contract file later became a one-way alias, then was removed.

## Owner-approved changes on 20 December 2026

The owner approved retiring the three skills and turning the checks on as a blocking gate directly, without pilots, with backups.

- **Backups:** `~/Archive/agents-pre-1a-20261220/`: `agents-dir.tgz` (all of `~/.agents`, dirty tree included), `client-entries.tgz` (Claude/Codex/Gemini entry files, `~/.claude/skills` links, `~/.codex/config.toml`), `codex-skills.tgz`, `using-agent-skills.SKILL.local.md`, `retired-skills/`. Branch `backup/pre-1a-20261220` in `~/.agents` points at `20bf647`.
- **Retired:** `bootstrap-trust-loop`, `correction-guard`, `correct`: moved to `retired-skills/`, their three `~/.claude/skills` links removed, router and contract point at `bootstrap.mjs --dry-run` + `doctor.mjs` and debugging + TDD + `correction.proof`. `tests/trust-loop/retirement.test.mjs`.
- **Third-party skills untracked** in `~/.agents` (`skills/*` is git-ignored); files stay on disk. Provenance: `.skill-lock.json`, `docs/third-party-skills.md`. History still contains them. The former first-party skills `codebase-analysis`, `quiz-me` and `daily-activity-summary` were removed on 21 December 2026.
- **Addy parity:** 25 of 26 Addy/vercel skills matched upstream byte for byte; `using-agent-skills/SKILL.md` carried the local routing table, now restored to upstream `57d90c8` (local copy archived).
- **Blocking gate for `~/.agents`:** `.trust-loop/adapter.json`, `Makefile` (`unit`, `static`, `integration`, `test`, `gate`), `node-check.mjs` + `node-reporter.mjs` (node:test to check-v1), `static-check.mjs`, `.githooks/pre-push` (`core.hooksPath .githooks`), `.github/workflows/trust-loop.yml`. Gate on the integrated tree against `037f6df` (first commit with an adapter): exit 0, PASS (132 unit, 76 static, 4 integration, 3 behaviors, 2 boundary cases). Against the pre-1A base: exit 2, `adapter` UNPROVEN (no base adapter), as designed.
- **Bootstrap consequence:** until a commit with the adapter is on `origin/main`, the pre-push hook (base `origin/main`) and CI exit 2 for this branch. The first push needs the owner's explicit `--no-verify`, or a merge decision.

## Plan items not done, and why

| Plan item | State | Blocker |
|---|---|---|
| Gemini CLI / Antigravity entries | `~/.gemini/GEMINI.md` now links to `~/.agents/AGENTS.md`; the contract alias is gone | Gemini CLI still not on PATH; Antigravity live probe still UNPROVEN |
| Tooling-checkout override (`~/.agents/AGENTS.override.md`, machine-local) | Not created | Optional: inside `~/.agents` Codex loads the canonical text as both global and project file |
| Required status check for `trust-loop` on `main` | Not configured | GitHub branch-protection change (owner) |
| Two repository pilots | Tutor slices 1-3 passing (report-only, local) on pin `0efeb28`; Python not started | Tutor `chore/trust-loop-pilot` (local, not pushed) vendors pin `0efeb28`. Controls: good PASS; calculator or browser defect FAIL; hollow safeguard test UNPROVEN; mutation score below break FAIL; skipped journey FAIL or UNPROVEN; backend-only change needs no browser. Evidence: `~/Work/qa-runs/2026-12-21-tutor-trust-pilot/SUMMARY.md`. Still open: CI job, independent review, owner approval, Stryker for `backend` and `qa`, then `agent-eval-lab` |
| Skill catalog trim (large rarely used descriptions) | Planned, awaiting owner decisions | [`plans/2026-12-21-skill-catalog-trim.md`](plans/2026-12-21-skill-catalog-trim.md): per-client hiding from a tracked manifest, budget 13,500 characters, plus a checkout guard |

## Pending owner decisions

1. ~~Merge PR #16~~: merged 21 December (`ebd61cb`). The pull into `~/.agents` deleted 35 untracked third-party skill folders' files (tracked on the old `main`); restored the same day from `~/Archive/agents-pre-1a-20261220/agents-dir.tgz` and the upstream Addy clone; `make parity` 27/27, catalog identical to before.
2. **Gemini / Antigravity probe** (row above). The entry switch landed on 21 December 2026; a live probe is still open.
3. **Tutor binding** of the gate (its own adapter) is plan "Tutor next", outside 1A.
