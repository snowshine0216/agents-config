# Phase 2 · Step 6a — QA (web projects only)

Goal: verify the web/browser-driven implementation against the spec's acceptance criteria, with evidence. This phase runs only when the project is classified as web at intake.

## Tests pass ≠ QA passed

**A green `npm test` / `pytest` / `cargo test` is not QA.** It's a precondition for QA. QA also requires:

- An **adversarial check** — a test the original spec didn't explicitly call out but that should be true (delete a fixture, mutate an assertion, confirm the test still catches a regression). This catches tests that pass for the wrong reason.
- A **per-acceptance-criterion walkthrough** — each bullet from `items/<id>-spec.md` → "Acceptance criteria" gets verified independently, with evidence cited (file:line for code paths, command output for behavior).
- A **written verdict file** — `<run-dir>/items/<id>-qa.md` with an explicit `Verdict: PASS` or `Verdict: FAIL` line. Without the file on disk, QA did not happen, regardless of what the terminal said.

The [merge.md](merge.md) pre-merge gate `grep`s the verdict file directly. There is no path where "I just ran the tests" satisfies QA — see [red-flags.md](red-flags.md).

**Non-web projects do not run qa.** They run `verify` instead (see [verify.md](verify.md)). Web-vs-non-web classification is detected at intake and recorded in MASTER-PLAN.md; the orchestrator dispatches exactly one of qa or verify per item, never both.

## REQUIRED SKILL

Primary skill: `qa` (web-only, browser-driven 10-phase QA via `runtime browser tooling` MCP). No override path.

Invoke via:

Use `qa` through the runtime's skill mechanism (`$qa` in Codex) when installed. Otherwise execute the acceptance-criteria and browser-evidence checklist directly.

## How it fits the loop

**QA runs only in web projects.** It runs in parallel with pr-review after ship ([pr-review.md](pr-review.md)). Review is completed inside the ship phase from canonical evidence or a direct `reviewer` fallback ([ship.md](ship.md) → "Capturing ship's built-in review") — there's no separate review task. `verify` does NOT run in web projects. Project-type detection at intake (web vs non-web) decides whether the orchestrator dispatches `qa` (this phase) or `verify` ([verify.md](verify.md)); they're mutually exclusive.

QA dispatches the **`reviewer` role**. Resolve its model through [runtime.md](runtime.md). A web QA PASS requires real browser evidence; if no browser capability exists, stop rather than fabricate a verdict.

The QA subagent gets a self-contained prompt (see [subagent-prompts.md](subagent-prompts.md) → "QA"). It must:

1. Check out the sub-branch
2. Run the project's test command — confirm pass count matches what the spec/plan promised
3. Run the project's build command — confirm exit 0
4. **Adversarial check:** something the spec didn't explicitly test but should be true (delete a fixture and confirm the test still detects regression, mutate an assertion target, etc.) — this catches tests that pass for the wrong reason
5. Verify acceptance criteria from `items/<id>-spec.md` one by one
6. **Write the verdict file** at `<run-dir>/items/<id>-qa.md` — first line MUST be `Verdict: PASS` or `Verdict: FAIL` (the [merge.md](merge.md) gate `grep`s this line). Body cites evidence per acceptance criterion.
7. Report PASS / FAIL with evidence — concrete failing assertions only, not vibes

Subagent response cap: 250 words.

## Triage

QA findings feed into [triage-fix.md](triage-fix.md):

| Finding | Action |
|---------|--------|
| FAIL with reproducible failure | Fix before merge. Re-QA. |
| PASS with caveats (e.g. one flaky test) | Note in PR comment. Ship. |
| PASS clean | Proceed to merge. |

## Output

1. Verify `<run-dir>/items/<id>-qa.md` exists and `grep -q "Verdict: PASS"` succeeds — without the file, QA did not happen and the [merge.md](merge.md) gate will refuse.
2. Update PROGRESS.md QA column to ✅ on PASS, ⚠️ on FAIL — with the verdict file path in the evidence cell (see [decompose.md](decompose.md) → "PROGRESS.md evidence cells").
3. Mark `<id>-qa` complete in PROGRESS.md only after the verdict file exists; mirror it to the runtime task API when available.
4. Proceed to [triage-fix.md](triage-fix.md) once both post-ship verifiers (qa and pr-review) and the inline review verdict from `ship` have reported. That's three verdict files total; the loop exit contract requires all three PASS / PASS-WITH-NITS.
