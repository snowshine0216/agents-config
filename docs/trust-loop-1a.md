# Plan 1A · Global instructions and skills — implementation record

Source plan: Tutor checkout `tasks/plan-global-verification.md` (20 December 2026). Branch `feat/global-verification-1a`, worktree `~/Work/agent/trust-loop-1a`, built on `3ac55a4`: a snapshot of the uncommitted trust-loop sources in `~/.agents` over `20bf647`. The dirty `~/.agents` checkout and every live client file were left untouched.

## Pin

| Field | Value |
|---|---|
| Revision | `81c5be121d81509ffe8eefe5e3f545216b675959` |
| Bundle | `trust-loop-81c5be121d81.tar.gz`, sha256 `9d77aa2b0c728ba3ab8f53dd69383912c7801cc1c15bb9fc36b0aeef679f81c5` |
| Schemas | `trust-loop/adapter-v1`, `plan-v1`, `run-v1`, `verdict-v1`, `check-v1` |
| CLI | `1.0.0`, digest in `PIN.json` |
| Clean rerun | 119/119 passed from the extracted bundle, throwaway `HOME`, no global skills or hooks (Node v24.14.1) |
| Evidence | `~/Work/agent/trust-loop-1a-pin/<revision>/` (`PIN.json`, `test-output.txt`, `fixture-report.json`, bundle) |

This proves the shared mechanism in fixtures only. Real cross-project portability still needs the two repository pilots below.

## Status against the 1A review criteria

| Criterion | Status | Evidence or gap |
|---|---|---|
| Unmapped decoder triggers classification; once classified, property and fuzz cases are required; planning writes nothing | Mechanism MET; agent behavior UNPROVEN | `classification` and `check.classes` gaps in `obligations.test.mjs` and the portability `plan` test. Whether an agent then writes the missing tests unprompted needs a fresh-client probe |
| Local verification and CI reject removal of a required check from policy and results; restoring passes; rerun adds no duplicates | Local MET; CI UNPROVEN | Portability control "case removed from policy and results" exits 2 on npm and Make. No CI job is wired to `trust-loop.mjs verify` yet |
| Addy-owned files match the pinned source; a one-byte override and an ambiguous duplicate fail | NOT STARTED (ambiguity detection only) | `skill-registry.mjs` marks same-name skills from different sources `ambiguous`. Digest parity with Addy and restoring upstream `using-agent-skills` are migration step 2 and were not done |
| Every removed rule has one surviving owner and a passing behavior check | NOT APPLICABLE YET | No skill or rule was retired; retirement waits for two pilots |
| Repeat install and restore preserve user changes; per-client discovery, routing and refusal evidence | Installer MET in temp homes; clients UNPROVEN | `entry-links.test.mjs` (idempotence, exact restore, interrupted install, concurrent edits). `autoLoadProbe` exists but no live client session was run |
| Without Pstack, six rules pass positive and reject negative controls in both fixtures; path or command changes need only adapter edits | MET | 17 portability controls, identical verdicts and exit codes on npm and Make; layouts differ only in adapter and native files |
| No new custom skill duplicates a working check; unproven clients listed | MET | No new `SKILL.md`. Unproven: Claude, Codex, Gemini CLI, Antigravity auto-loading and routing |

## Independent review

A fresh read-only reviewer (same model family, not the builder's context) reviewed `3ac55a4..3e10f6b`. It confirmed two bypasses to PASS without evidence (non-ASCII paths dropped every requirement; killed or timed-out checks counted as passing and one command could supply another class's evidence) and five lesser issues. All were fixed in `12f11c2` with failing-first regressions in `tests/trust-loop/review-findings.test.mjs`. A recheck reran the original probes (all FIXED) and found three regressions from the fixes (over-broad prose exemption, whole `.trust-loop/` exempt, unchecked correction attempt status), fixed in `81c5be1`. The recheck of `81c5be1` itself was not run; treat it as self-verified.

## What changed in behavior

- Prompt router: `untrusted-input` requires contract, property and fuzz; no fuzz-for-property fallback; observed failures ("the parser missed a field") route to correction; verify skills are selected only from auto registrations (closes the `benchmark-checklist` / `no-comments` leak).
- New adapter-driven `plan / run / verify` CLI with exit codes 0/1/2 and the six shared rules.
- `install.mjs` no longer writes `~/.agents/AGENTS.md`. New `entry-links.mjs` for the link/import cutover.
- Canonical `AGENTS.md` drafted in this branch (contract merged, pointer removed). `OPERATING-CONTRACT.md` unchanged.

## Pending owner decisions (nothing below was done)

1. **Integrate the branch into `~/.agents`.** That checkout is dirty on `fix/trust-workflow-audit`; this branch already contains its trust-loop sources. Choose merge, rebase or replacement there.
2. **Classify the unique lines in `~/.codex/AGENTS.md`** (59 against today's 8-line `AGENTS.md`; recount against the merged file with `node scripts/trust-loop/entry-links.mjs --home ~ --clients codex,claude,gemini`, once the canonical file is live). Each line goes to canonical, `~/.codex/client-notes.md`, reviewed `developer_instructions`, or is dropped (for example stale `qa` references). Inventory `~/.claude/AGENTS.md` the same way.
3. **Live client probes** (fresh authorized sessions; may spend): forced file-read challenge and `autoLoadProbe` per client, Gemini CLI separately from Antigravity.
4. **Cutover** of verified entries with `entry-links.mjs --apply --backup-dir <new dir>`, keeping backups outside discovery paths.
5. **Pilots before retirement or activation.** Bind Tutor (plan "Tutor next") and a second stack (plan 1B) in report-only mode; only then retire `bootstrap-trust-loop`, `correction-guard` and `correct` and make the CLI a blocking gate.
6. **Addy parity** (migration step 2): move the custom trigger table out of `using-agent-skills` into shared policy and compare pinned upstream digests.
