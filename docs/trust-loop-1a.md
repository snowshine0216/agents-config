# Plan 1A · Global instructions and skills — implementation record

Source plan: Tutor checkout `tasks/plan-global-verification.md` (20 December 2026). Branch `feat/global-verification-1a`, worktree `~/Work/agent/trust-loop-1a`, built on `3ac55a4`: a snapshot of the uncommitted trust-loop sources in `~/.agents` over `20bf647`. The dirty `~/.agents` checkout and every live client file were left untouched.

## Pin

| Field | Value |
|---|---|
| Revision | `52e67c9b7de7f6ccdd4b87ae005e4eeee452549f` (earlier pin: `81c5be1`) |
| Bundle | `trust-loop-52e67c9b7de7.tar.gz`, sha256 `d53022c740c59153731afc3f8e0f47334578fde4ac53670f7876bdfe8b4672ef`; ships no skill files |
| Schemas | `trust-loop/adapter-v1`, `plan-v1`, `run-v1`, `verdict-v1`, `check-v1` |
| CLI | `1.0.0`, digest in `PIN.json` |
| Clean rerun | 133 passed, 1 skipped (Pstack content check: no skills in the bundle), 0 failed from the extracted bundle, throwaway `HOME`, no global skills or hooks (Node v24.14.1) |
| Evidence | `~/Work/agent/trust-loop-1a-pin/<revision>/` (`PIN.json`, `test-output.txt`, `fixture-report.json`, bundle) |

This proves the shared mechanism in fixtures only. Real cross-project portability still needs the two repository pilots below.

## Status against the 1A review criteria (updated 20 December 2026)

| Criterion | Status | Evidence or gap |
|---|---|---|
| Unmapped decoder triggers classification; once classified, property and fuzz cases are required; planning writes nothing | Mechanism MET; agent behavior UNPROVEN | `obligations.test.mjs`, portability `plan` test. Whether an agent writes the missing tests unprompted needs a live client probe |
| Local verification and CI reject removing a required check from policy and results; restoring passes; rerun adds no duplicates | Local MET; CI wired, UNPROVEN on GitHub | Portability control exits 2 on npm and Make. `trust-loop.yml` runs on PR #16, but `main` has no adapter yet, so the hosted gate is UNPROVEN until it merges. Not a required status check (branch protection not configured) |
| Addy-owned files and references match the pinned source; a one-byte override and an ambiguous duplicate fail | Mechanism MET; live FAIL on one reference | `skill-parity.mjs` + `skill-parity.test.mjs`. Live (`make parity`): 26/26 managed skills equal their pinned `skillFolderHash`, none ambiguous; upstream `using-agent-skills` routes to `accessibility-engineering`, which upstream 0.6.20 ships but is not installed here |
| Every removed rule has one surviving owner and a passing behavior check; no client permission weakened | MET for Codex lines and retired skills; Claude-only file pending | `docs/agents/codex-line-classification.json` + `codex-fold.test.mjs`; `retirement.test.mjs`; `contract-parity.test.mjs`. `~/.claude/AGENTS.md` not inventoried (readers unknown) |
| Repeat install and restore preserve user changes; per-client discovery, routing and refusal evidence | Installer MET in temp homes; Codex discovery MET offline; routing and refusal UNPROVEN | `entry-links.test.mjs`. Offline Codex 0.179.0 probe of the post-cutover layout (temp HOME, link, trusted repo): shared and blocking-gate markers once as user text from root and subdirectory, project marker once (`~/Work/agent/trust-loop-1a-pin/probes/codex-offline-20261220/`). Claude, Gemini CLI, Antigravity: not probed |
| Without Pstack, six rules pass positive and reject negative controls in both fixtures; path or command changes need only adapter edits | MET | 17 portability controls; bundle rerun without skills |
| No new custom skill duplicates a working check; unproven clients listed | MET | No new `SKILL.md`. Unproven: Claude, Gemini CLI, Antigravity loading; every client's routing and refusal |

## Independent review

A fresh read-only reviewer (same model family, not the builder's context) reviewed `3ac55a4..3e10f6b`. It confirmed two bypasses to PASS without evidence (non-ASCII paths dropped every requirement; killed or timed-out checks counted as passing and one command could supply another class's evidence) and five lesser issues. All were fixed in `12f11c2` with failing-first regressions in `tests/trust-loop/review-findings.test.mjs`. A recheck reran the original probes (all FIXED) and found three regressions from the fixes (over-broad prose exemption, whole `.trust-loop/` exempt, unchecked correction attempt status), fixed in `81c5be1`. The recheck of `81c5be1` itself was not run; treat it as self-verified.

## What changed in behavior

- Prompt router: `untrusted-input` requires contract, property and fuzz; no fuzz-for-property fallback; observed failures ("the parser missed a field") route to correction; verify skills are selected only from auto registrations (closes the `benchmark-checklist` / `no-comments` leak).
- New adapter-driven `plan / run / verify` CLI with exit codes 0/1/2 and the six shared rules.
- `install.mjs` no longer writes `~/.agents/AGENTS.md`. New `entry-links.mjs` for the link/import cutover.
- Canonical `AGENTS.md` drafted in this branch (contract merged, pointer removed). `OPERATING-CONTRACT.md` unchanged.

## Owner-approved changes on 20 December 2026

The owner approved retiring the three skills and turning the checks on as a blocking gate directly, without pilots, with backups.

- **Backups:** `~/Archive/agents-pre-1a-20261220/`: `agents-dir.tgz` (all of `~/.agents`, dirty tree included), `client-entries.tgz` (Claude/Codex/Gemini entry files, `~/.claude/skills` links, `~/.codex/config.toml`), `codex-skills.tgz`, `using-agent-skills.SKILL.local.md`, `retired-skills/`. Branch `backup/pre-1a-20261220` in `~/.agents` points at `20bf647`.
- **Retired:** `bootstrap-trust-loop`, `correction-guard`, `correct`: moved to `retired-skills/`, their three `~/.claude/skills` links removed, router and contract point at `bootstrap.mjs --dry-run` + `doctor.mjs` and debugging + TDD + `correction.proof`. `tests/trust-loop/retirement.test.mjs`.
- **Third-party skills untracked** in `~/.agents` (`.gitignore` allowlists `codebase-analysis`, `quiz-me`, `daily-activity-summary`); files stay on disk. Provenance: `.skill-lock.json`, `docs/third-party-skills.md`. History still contains them.
- **Addy parity:** 25 of 26 Addy/vercel skills matched upstream byte for byte; `using-agent-skills/SKILL.md` carried the local routing table, now restored to upstream `57d90c8` (local copy archived).
- **Blocking gate for `~/.agents`:** `.trust-loop/adapter.json`, `Makefile` (`unit`, `static`, `integration`, `test`, `gate`), `node-check.mjs` + `node-reporter.mjs` (node:test to check-v1), `static-check.mjs`, `.githooks/pre-push` (`core.hooksPath .githooks`), `.github/workflows/trust-loop.yml`. Gate on the integrated tree against `037f6df` (first commit with an adapter): exit 0, PASS (132 unit, 76 static, 4 integration, 3 behaviors, 2 boundary cases). Against the pre-1A base: exit 2, `adapter` UNPROVEN (no base adapter), as designed.
- **Bootstrap consequence:** until a commit with the adapter is on `origin/main`, the pre-push hook (base `origin/main`) and CI exit 2 for this branch. The first push needs the owner's explicit `--no-verify`, or a merge decision.

## Plan items not done, and why

| Plan item | State | Blocker |
|---|---|---|
| Cutover (`entry-links.mjs --apply --backup-dir <dir> --classification codex=docs/agents/codex-line-classification.json`, clients `codex,claude`) | Ready; dry run plans `replace-with-link` (Codex) and `update-import` (Claude) | Owner go-ahead; plan step 4 asks for client probes first |
| Live client probes (fresh sessions, plan-only stop, refusal, no hint about source path) | Codex offline input assembly only | Fresh Claude/Codex sessions use the owner's model quota; Gemini CLI is not on PATH; Antigravity untested |
| Retire `OPERATING-CONTRACT.md` | Synced and parity-tested while it has readers | After cutover and probes: delete it (or leave a one-line pointer to `AGENTS.md`), update the legacy-path detection in `install.mjs`, `doctor.mjs`, `discovery.mjs`, `clients.mjs`, `entry-links.mjs` and their tests in the same change, rerun `codex-fold` and `contract-parity` (which then skips visibly) |
| Gemini / Antigravity entry | Dry run would link | Separate probes per client (plan); `~/.gemini/config/skills` absent, so no same-name override today |
| `~/.claude/AGENTS.md` inventory and stale `qa` line | Not touched | Readers unknown; a Claude probe decides whether it loads |
| Tooling-checkout override (`~/.agents/AGENTS.override.md`, machine-local) | Not created | Only after verified global loading (plan); avoids the canonical text loading twice inside `~/.agents` |
| Required status check for `trust-loop` on `main` | Not configured | Branch-protection change on GitHub (owner) |
| Two repository pilots | Not run | Owner chose direct activation; real cross-project portability stays UNPROVEN until Tutor and a second stack bind adapters |
| Always-loaded context budget (~4 KB core) | Proposed only | Canonical grew to ~12.7 KB with the fold; trim before or with cutover |

## Pending owner decisions

1. **Push and merge** `feat/agents-1a-live` in `~/.agents` to `origin/main` (needs go-ahead; first push bypasses the bootstrap gap).
2. **Canonical cutover** (`entry-links.mjs --apply --backup-dir <new dir>`): fold the classified `~/.codex/AGENTS.md` lines into canonical `AGENTS.md`, then link Codex and switch Claude's import. Not run.
3. **Live client probes** (fresh sessions; may spend): `autoLoadProbe` per client. Not run; all clients remain UNPROVEN.
4. **Tutor binding** of the gate (its own adapter) is plan "Tutor next", outside 1A.
