# Phase 2 · Step 6 (non-web projects) — Behavioral verify

Goal: smoke-test the actual running CLI/server/library against `items/<id>-spec.md` acceptance criteria for non-web projects (CLI tools, libraries, non-HTTP servers, daemons). Distinct from `qa` (the web-only verifier — they are mutually exclusive based on project type) and review (static analysis). This is the behavioral verifier in the post-ship verification block for non-web projects; it protects goal 1 (code quality) by catching bugs that pass unit tests but break the real surface.

## REQUIRED SKILL

**You MUST invoke `verify` for behavioral verification when available.**

Dispatched through the `reviewer` role, using `verify` when installed:

```
Dispatch(role="reviewer", ...)
```

See [subagent-prompts.md](subagent-prompts.md) → "Verify" for the full template.

## How it fits the loop

**Verify runs only in non-web projects.** It runs in parallel with pr-review after ship ([pr-review.md](pr-review.md)). Review is completed inside the ship phase from canonical evidence or a direct `reviewer` fallback ([ship.md](ship.md) → "Capturing ship's built-in review") — there's no separate review task. `qa` does NOT run in non-web projects. Project-type detection at intake (web vs non-web) decides whether the orchestrator dispatches `verify` (this phase) or `qa` ([qa.md](qa.md)); they're mutually exclusive. Findings feed [triage-fix.md](triage-fix.md).

## What verify does

1. **Detect the entry point** (see fallback chain below).
2. **Execute it** in a controlled environment.
3. **Observe behavior** against each acceptance criterion from `items/<id>-spec.md`.
4. **Cite evidence**: command output, screenshot path, URL response, stderr stream.
5. **Write `items/<id>-verify.md`** per the verdict format.

## Entry-point fallback chain

The verify subagent picks the first applicable option:

1. **Project smoke command** — defined in `package.json` scripts (`smoke`, `e2e`, `start`), `Makefile` (`make smoke`), `justfile`, etc.
2. **CLI** — invoke the CLI with realistic inputs derived from the spec's acceptance criteria.
3. **Server** (non-web — daemons, gRPC services, workers, background processors) — boot, exercise the changed surfaces, assert behavior.
4. **Library** (no entry point) — see "Library escape hatch" below.

## When `verify` is unavailable

`verify` may not be installed in every environment. Fallback chain:

1. Use the project's smoke command directly via Bash.
2. If no smoke command exists, follow the entry-point detection above without the `verify` skill wrapper.
3. **Never write `Verdict: PASS` without having actually exercised the entry point in this message.**

Document the fallback in `items/<id>-verify.md` under a `Fallback used:` line.

## Library escape hatch

Pure libraries (no executable surface; tests are the only consumer-visible behavior) get a sanctioned PASS:

```
Verdict: PASS
Source: library escape hatch
Reason: No entry point — verification deferred to consumers via the test suite.
```

This is **only legal** when the project genuinely has no runnable entry point. "I don't want to run the CLI" or "the server is hard to boot" do not qualify.

## Verdict file (`items/<id>-verify.md`)

First line MUST start `Verdict: `.

```
Verdict: PASS
Role: reviewer
Source: verify       # or "library escape hatch" or "Fallback used: <command>"
Entry point exercised: <command or URL>
Observed behavior:
  - <acceptance criterion> — observed <evidence: output snippet | screenshot path | response body>
  - <acceptance criterion> — observed <evidence>
Failures: none
```

`Verdict: FAIL` when any acceptance criterion failed to manifest, or the entry point crashed/errored unexpectedly. FAIL routes through [triage-fix.md](triage-fix.md).

## Apply `verification-before-completion`

The iron law applies in full force here — verify is literally the "evidence before claims" gate. Do not write `Verdict: PASS` without:

1. Running the entry-point command in this message.
2. Reading the output.
3. Mapping the output to each acceptance criterion.

If you find yourself thinking "should work" or "looks like it works," you have not verified — write FAIL.

## Red flags

| Thought | Reality |
|---------|---------|
| "We ran the test command in CI, so verify is redundant" | Tests assert what you wrote them to assert. Verify exercises the actual user surface (CLI invocation / server boot). Both can be green simultaneously when the test suite has gaps; verify catches that. |
| "`verify` isn't installed, just write PASS" | NO. Use the fallback chain. Never fabricate evidence. |
| "Library has no entry point, write FAIL" | Libraries get the escape hatch — `Verdict: PASS` with the library reason. FAIL on a library is misclassification. |
| "The entry point is hard to boot, skip" | Then the spec was wrong to claim shippability. Either verify or write FAIL with the boot failure as evidence. |
| "I'll just read the diff to verify" | That's review, not verify. Verify requires execution. |

## Output

1. Verify `<run-dir>/items/<id>-verify.md` exists and `grep -qE "^Verdict: (PASS|FAIL)"` succeeds.
2. Update PROGRESS.md Verify column to ✅ on PASS, ⚠️ on FAIL.
3. Mark `<id>-verify` complete in PROGRESS.md and mirror it to the runtime task API when available.
4. Proceed to [triage-fix.md](triage-fix.md) once both post-ship verifiers (verify and pr-review) and the inline review verdict from `ship` have reported. That's three verdict files total; the loop exit contract requires all three PASS / PASS-WITH-NITS.
