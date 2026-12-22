# Handoff

> **STALE since 22 December 2026. Do not resume round 37 or phase 2C from this file.** The owner dropped the eval routing work. Continue from [the new plan](../plans/2026-12-22-eval-skill.md).

## Active work

- Goal and accepted scope: fix the four required findings from the Codex review of `5374647` (eval routing, round 37). The owner merged PR #37 first and asked for this follow-up. Scope: routing and suite code under `scripts/trust-loop/` and `scripts/eval/`, plus their tests. Out of scope: eval phases 2C, 3A, 2D, 3B and 2E, live or paid calls, eval gate activation, Tutor production work.
- Spec and ticket links: `docs/plans/2026-12-21-eval-workflow-2ab.md` (see "Revision 2026-12-22"), `skills/eval/SKILL.md`. Merged PRs: #36 (2A–2B), #37 (structural write authority, run writes nothing).
- Integration branch and current commit: `fix/eval-routing-round37`, cut from `main` at `af6215b` (merge of PR #37). This handoff is the only commit on it.
- Ready, active, and blocked tickets with owners: four required findings below, ready, owner unassigned. Nothing blocked.
- Active owned worktrees, if any (run/owner/ticket/branch/path): none.

## Evidence and decisions

- Completed requirements with executed commands, results, and artifacts (on `5374647`, now in `main`):
  - `make test` 490/490, `make unit` 486/486, `make static` 151/151, `make integration` 4/4, `make catalog` ok, `make gate` PASS with no mismatches. PR #37 GitHub `gate` check passed.
  - Probe script: `~/Work/agent/eval-2ab-verify-5374647.mjs <repo>` (reviewer witnesses, controls, timings).
- Review findings and the exact revision reviewed: Codex `gpt-6.3-astra` medium reviewed `5374647e0b93ee38ff9ac30f07d5c0b6e3509643` and requested changes (brief: `~/Work/agent/eval-2ab-codex-review-5374647-spec.md`). It confirmed that no prompt or correction text grants implement writes and that only `--save` writes `eval/result.json`. The four required findings below select run instead of plan, or route JavaScript to eval. None grants implement writes. In run mode the suite writes no files but executes the project's `eval/check.test.mjs`.
  1. **Quote stripping hides approval conditions.** `eval-classify.mjs:14–27,52–55`. The double-quote pass in `unquoted()` runs before the single and corner quote passes, so inch marks pair across separate targets and swallow the approval clause. Witnesses (both route to run at intake and as corrections; expected plan): `Run eval for '5" displays'. Wait for approval before testing '6" displays'.` and `Run eval for 「5" screens」. Wait for approval before testing 「6" screens」.` Remedy: one quote-aware traversal that respects the active outer delimiter, shared by approval detection and JavaScript detection (`eval-js.mjs` already has `skipQuoted` with precomputed closers).
  2. **JavaScript corrections can select or keep run.** `eval-classify.mjs:136–147` (`evalReassessFlags`), `plan-reassess.mjs:39–53`, `routing.mjs:163–171`. `reassessPlan(deriveWorkflowPlan({ prompt: 'eval' }), { corrections: ['eval(source) // read-only'] })` yields `--mode run` because `readOnlyRestriction()` sets `forceRun`. `reassessPlan(deriveWorkflowPlan({ prompt: 'Run eval' }), { corrections: ['eval(source)'] })` keeps run. Remedy: apply `jsEval` before `forceRun` and before retained-mode fallback (JavaScript correction means plan). Test from clarify, run, plan and implement states. The existing R4 test (`tests/trust-loop/eval-routing-round36.test.mjs:71–81`) only starts from plan.
  3. **Escaped identifiers hide eval calls.** `eval-js.mjs:88–95,109–118`. `const f = eval; ev\u0061l(source)` (literal backslash) compiles and routes to run, with or without `intent: 'eval'`. Remedy: when the prompt compiles, decode `\uXXXX` and `\u{...}` escapes inside identifiers (or treat any `\u` escape adjacent to identifier characters in a compilable eval prompt as a call) before the raw scan. Keep quoted-target controls.
  4. **Some implement requests fall through to run.** `eval-classify.mjs:124–133` (`implementEvalMention`, `modeOf`). Witnesses (expected plan, writes blocked): `Implement an eval for SQL. Run eval after that.`, `Implement an $eval for SQL`, `Implement an **eval** for SQL`. Remedy: an implement mention wins over a later run directive, and `implementEvalMention` accepts `$eval` and markdown-formatted targets the same way intake does.
- Decisions already accepted or delegated:
  - Contract: prompt text selects only plan, run or clarify. Implement needs `approveImplementation` with no correction text, and any later text drops back to plan.
  - Any unquoted approval or permission word holds at plan. Over-blocking to plan is acceptable; under-blocking is a defect.
  - JavaScript eval stays off the eval route. Conservative false positives are acceptable.
  - Run writes nothing by default; `--save` persists, and the router never emits it.
  - Owner merged PR #37 over the reviewer's request-changes verdict because it is strictly safer than the previous `main`.
  - Codex reviews use `gpt-6.3-astra` at medium effort; the owner allowed a Sonnet subagent for fixes.
  - Local scoped commits are fine. Merging needs the owner's go-ahead.
- Known gaps, failing checks, and material questions:
  - Pre-existing: unmatched `“` in `unquoted()` is quadratic (~1.1 s at 16k chars, same before #36). Finding 1's single-traversal remedy would also fix it.
  - `routing.mjs` is 237 lines, over the 200-line module limit (244 before #37).
  - The reviewer could not establish a worst-case bound for `vm.Script` compile time; measured families scale linearly.
  - Offline upstream sibling resolution remains UNPROVEN.
  - The older handoff `docs/handoffs/2026-12-21T164000-eval-workflow-2ab.md` is superseded by this one.

## Resume

- Remaining work in dependency order:
  1. Write failing tests for the four findings (new file, for example `tests/trust-loop/eval-routing-round37.test.mjs`, under 200 lines; check every JavaScript witness with `node:vm`). Confirm they fail on `af6215b` for the intended reason.
  2. Fix 2 and 4 first (small, local). Then 1 (shared quote traversal; also add a linear-time test for unmatched `“`). Then 3.
  3. Full verification on a clean committed tree: `make test unit static integration catalog`, `node scripts/trust-loop/routing.mjs --prompt "eval worksheet generation"` (expect eval/run, writes false), `make gate`, and the probe script above.
  4. Push, open a PR against `main`, and start a fresh read-only Codex review (`orca agent launch --agent codex --model gpt-6.3-astra --effort medium`) with a brief in `~/Work/agent/`.
  5. Merge only on the owner's go-ahead.
- Environment or account facts needed to resume (reference secret names, never values): `gh` account `snowshine0216` (`gh auth switch --user snowshine0216`, unset `GH_TOKEN`/`GITHUB_TOKEN`). Orca CLI: `/Applications/Orca.app/Contents/Resources/bin/orca`.
- Exact next command or action: `cd ~/.agents && git switch fix/eval-routing-round37`, then write the failing tests from the four witnesses above.
