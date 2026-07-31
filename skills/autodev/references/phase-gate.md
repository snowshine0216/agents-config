# Phase Gate — Verify Before Advancing

Goal: refuse to mark a phase complete unless the required artifacts exist on disk. This is the structural backstop for the [red-flags.md](red-flags.md) self-check — if you forget to ask yourself the question, the gate catches it.

## The iron law

> **NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE.**
>
> If you haven't run the verification command in this message, you cannot claim it passes.

Every phase-state completion and each PROGRESS.md ✅ write must be preceded by the gate command (`test -f`, `grep -q`, etc.) **in the same message** — not recalled from earlier or inferred from a subagent report.

Skip the gate command = lie. Run the command, read the output, then mark the phase.

This is a **read-only check.** Run it before flipping a PROGRESS.md column from ⏳/🔄 to ✅ and before mirroring completion into any runtime task API.

## When to run the gate

At every phase transition for an item. Specifically:

| Phase just finished | Run gate before marking | Required artifacts (the gate checks) |
|--------------------|-------------------------|--------------------------------------|
| spec | `001-spec` state complete + PROGRESS spec col ✅/⏭️ | `<run-dir>/items/<id>-spec.md` exists, non-empty, has Goal + Acceptance criteria |
| grill (backlog only in autonomous runs) | `001-grill` state complete + PROGRESS grill col ✅/⏭️ | backlog: `<run-dir>/items/<id>-grill.md` exists with `^Verdict: PASS`. Spec/plan modes: PROGRESS shows ⏭️ and grill.md is absent (both OK). |
| plan | `001-plan` state complete + PROGRESS plan col ✅/⏭️ | `<run-dir>/items/<id>-plan.md` exists, non-empty, has at least one verification command |
| branch | `001-branch` state complete + PROGRESS branch col ✅ | `git rev-parse --verify <branch>` exits 0; current branch matches |
| implement | `001-impl` state complete + PROGRESS impl col ✅ | impl subagent returned with a commit SHA; `git log <branch> --oneline` shows the commit |
| drift | `001-drift` state complete + PROGRESS drift col ✅ | `<run-dir>/items/<id>-drift.md` exists with `^Verdict: PASS` (FAIL routes through triage-fix before ship) |
| ship | `001-ship` state complete + PROGRESS ship and review cols ✅ | `<run-dir>/items/<id>-ship.md` exists with `PR: https://…` first line **and** `<run-dir>/items/<id>-review.md` exists with `^Verdict: (PASS|PASS-WITH-NITS)`; in Mode A, `gh pr view <branch>` also returns that PR |
| QA (web projects only) | `001-qa` state complete + PROGRESS QA col ✅ | `<run-dir>/items/<id>-qa.md` exists with explicit `^Verdict: PASS` line. **`<id>-verify.md` must NOT exist** (project type is web — see MASTER-PLAN.md `Project type:` line). |
| verify (non-web projects only) | `001-verify` state complete + PROGRESS verify col ✅ | `<run-dir>/items/<id>-verify.md` exists with explicit `^Verdict: PASS` line. **`<id>-qa.md` must NOT exist** (project type is non-web — see MASTER-PLAN.md `Project type:` line). |
| review | ship phase + PROGRESS review col ✅ | `<run-dir>/items/<id>-review.md` exists with explicit `^Verdict: PASS` or `PASS-WITH-NITS`; ship cannot complete without it |
| pr-review | `001-pr-review` state complete + PROGRESS pr-review col ✅ | `<run-dir>/items/<id>-pr-review.md` exists with explicit `^Verdict: PASS` or `PASS-WITH-NITS`; direct reviewer fallback is required when the canonical skill is absent |
| fix (if entered) | `001-fix` state complete + PROGRESS fix col ✅ | latest 3 post-ship verdicts ({QA\|verify} + review + pr-review) all satisfy the loop exit contract |
| merge | `001-merge` state complete + PROGRESS merge col ✅ | `gh pr view <PR#>` returns `state: MERGED`; merge commit SHA on feature branch |

If a required artifact is missing, the gate fails. Do not mark the phase complete. Either:

1. **Loop back** — re-run the phase. The artifact is missing because the phase didn't actually do its work.
2. **Document an environmental stop** — only if the failure matches [stop-conditions.md](stop-conditions.md) (auth, build infra, declared budget ceiling).

There is **no third option.** "It looks done" / "the diff was clean" / "tests pass" are not artifacts.

## Absence-OK gates (per mode)

Three legitimate "the file shouldn't exist" cases are recognised by the gate. Outside these, every per-phase artifact above MUST exist.

- **`items/<id>-grill.md` absence is OK iff** PROGRESS.md shows `⏭️` in the grill column. This applies in **plan mode AND spec mode** in autonomous runs — both pre-complete grill ⏭️ (decisions #1 and #4 in [grill.md](grill.md)). In backlog mode the grill artifact MUST exist with `^Verdict: PASS`; absence is a gate error.
- **`items/<id>-qa.md` and `items/<id>-verify.md` are mutually exclusive (XOR).** Exactly ONE exists per item, selected by the `Project type:` line in `<run-dir>/MASTER-PLAN.md`:
  - Web project → `<id>-qa.md` MUST exist with `^Verdict: PASS`; `<id>-verify.md` MUST NOT exist. Its presence is a gate error (the orchestrator dispatched a subagent it shouldn't have).
  - Non-web project → `<id>-verify.md` MUST exist with `^Verdict: PASS`; `<id>-qa.md` MUST NOT exist. Same error rule.
- **`items/<id>-spec.md` and `items/<id>-plan.md` MUST always exist.** No absence-OK path in any mode. Plan-mode keeps the verbatim plan plus a 5-line spec stub (decision #2); spec-mode keeps the verbatim spec plus a writing-plans–produced plan; backlog-mode produces both via brainstorming + writing-plans.

## The hard prohibition

A `git merge` of a sub-branch into the feature branch **without** an opened PR + QA verdict file + review verdict file is a contract violation. The merge phase gate exists precisely to refuse this shortcut.

Concretely, before any `git merge` or `gh pr merge` for an item, ALL of these must succeed:

```
# Upstream verdicts
test -f <run-dir>/items/<id>-ship.md       && grep -q "^PR: https://" <run-dir>/items/<id>-ship.md
test -f <run-dir>/items/<id>-drift.md      && grep -q "^Verdict: PASS" <run-dir>/items/<id>-drift.md
# Case 3 (backlog mode only — grill pre-completed ⏭️ in spec and plan modes):
if [ "<mode>" = "backlog" ]; then
  test -f <run-dir>/items/<id>-grill.md    && grep -q "^Verdict: PASS" <run-dir>/items/<id>-grill.md
fi

# Three post-ship verdicts: exactly one of qa/verify (project-type XOR) + review + pr-review
project_type=$(grep -E '^Project type:' <run-dir>/MASTER-PLAN.md | awk '{print $3}')
if [ "$project_type" = "web" ]; then
  test -f <run-dir>/items/<id>-qa.md       && grep -q "^Verdict: PASS" <run-dir>/items/<id>-qa.md
  test ! -f <run-dir>/items/<id>-verify.md   # web project must NOT have a verify verdict
else
  test -f <run-dir>/items/<id>-verify.md   && grep -q "^Verdict: PASS" <run-dir>/items/<id>-verify.md
  test ! -f <run-dir>/items/<id>-qa.md       # non-web must NOT have a qa verdict
fi
test -f <run-dir>/items/<id>-review.md     && grep -qE "^Verdict: (PASS|PASS-WITH-NITS)" <run-dir>/items/<id>-review.md
test -f <run-dir>/items/<id>-pr-review.md  && grep -qE "^Verdict: (PASS|PASS-WITH-NITS)" <run-dir>/items/<id>-pr-review.md
```

In Mode A, also: `gh pr view <branch> --json url -q .url` returns the same URL recorded in the ship artifact. If any check fails, the merge is forbidden. See [merge.md](merge.md) → "Pre-merge check".

## How this interacts with runtime task APIs

The per-item state graph (see [../SKILL.md](../SKILL.md) → "Per-phase state graph") blocks merge on drift, ship, the active qa-or-verify state, pr-review, and fix. Ship itself is incomplete until both ship and in-flow review artifacts exist. Mirror these dependencies into a runtime task API when available.

The phase gate and on-disk artifacts are authoritative. Runtime task state is a helpful mirror, not a portability requirement.

## What this is NOT

- Not a substitute for QA. QA verifies the feature; this gate verifies that QA happened.
- Not a re-implementation of the protected-branches guardrail — see [protected-branches.md](protected-branches.md) for that orthogonal check.
- Not a retry budget. Failing the gate means the phase didn't finish; loop back, don't escalate.

## Evidence cells in PROGRESS.md

The gate's outputs become evidence cells in PROGRESS.md. See [decompose.md](decompose.md) → "PROGRESS.md evidence cells" for the column-by-column format. No evidence cell = no ✅.
