# Phase 3 — Final Validation

Goal: catch cross-cutting bugs that no individual item's QA could see — and verify that the per-item workflow actually ran for every IN-scope item — then close out the run.

Run this **even if the user didn't ask for it.** This phase is where this run's worst bugs hide (e.g. one PR introduces a stale reference, another PR removes the target — neither PR's QA catches it). It is also the last chance to detect a silent skip — see "Workflow-completeness audit" below.

## Scaling by mode

- **backlog** (N>1): run all checks below. Cross-cutting bugs are the whole point of this phase.
- **spec / plan** (N=1): collapse to a build + test sanity check on the merged branch (steps 1 and 2 only). Cross-item interaction analysis is N/A — there's no other item to interact with. Still write the close-out summary.

## Workflow-completeness audit (runs FIRST)

Before any cross-cutting checks, audit that every IN-scope item actually went through the workflow. This is the structural backstop against silently skipped phases — if an item is missing artifacts, no amount of green build counts as "complete".

```
N=$(grep -c '^| 0' <run-dir>/PROGRESS.md || true)   # count IN-scope rows (whatever your row format)
PROJECT_TYPE=$(grep -E '^Project type:' <run-dir>/MASTER-PLAN.md | awk '{print $3}')
MODE=$(grep -E '^mode:' <run-dir>/MASTER-SPEC.md | awk '{print $2}')

SHIPS=$(ls <run-dir>/items/*-ship.md    2>/dev/null | wc -l | tr -d ' ')
DRIFTS=$(ls <run-dir>/items/*-drift.md  2>/dev/null | wc -l | tr -d ' ')
REVS=$( ls <run-dir>/items/*-review.md  2>/dev/null | wc -l | tr -d ' ')
PR_REVS=$(ls <run-dir>/items/*-pr-review.md 2>/dev/null | wc -l | tr -d ' ')

# XOR verifier counts — exactly one set should equal N; the other must be 0
QAS=$(     ls <run-dir>/items/*-qa.md     2>/dev/null | wc -l | tr -d ' ')
VERIFIES=$(ls <run-dir>/items/*-verify.md 2>/dev/null | wc -l | tr -d ' ')

# Grill: backlog mode only; spec and plan pre-complete it
GRILLS=$(ls <run-dir>/items/*-grill.md 2>/dev/null | wc -l | tr -d ' ')
```

Then verify each artifact contains the expected verdict marker:

```
grep -L '^PR: https://'                    <run-dir>/items/*-ship.md       # MUST be empty
grep -L '^Verdict: PASS'                   <run-dir>/items/*-drift.md      # MUST be empty
grep -LE '^Verdict: (PASS|PASS-WITH-NITS)' <run-dir>/items/*-review.md     # MUST be empty
grep -LE '^Verdict: (PASS|PASS-WITH-NITS)' <run-dir>/items/*-pr-review.md  # MUST be empty

# XOR verifier check — only run the block matching PROJECT_TYPE:
if [ "$PROJECT_TYPE" = "web" ]; then
  grep -L '^Verdict: PASS' <run-dir>/items/*-qa.md    # MUST be empty (all qa files pass)
  # verify files MUST NOT exist in a web project:
  [ "$VERIFIES" -eq 0 ] || echo "ERROR: verify verdicts found in web project"
else
  grep -L '^Verdict: PASS' <run-dir>/items/*-verify.md  # MUST be empty (all verify files pass)
  # qa files MUST NOT exist in a non-web project:
  [ "$QAS" -eq 0 ] || echo "ERROR: qa verdicts found in non-web project"
fi

# Grill — backlog mode only:
if [ "$MODE" = "backlog" ]; then
  grep -L '^Verdict: PASS' <run-dir>/items/*-grill.md  # MUST be empty
fi
```

(For items that ended in BLOCKED or SKIPPED with a documented reason, an artifact may be absent only when the corresponding row records the reason. An unavailable canonical review skill is not a skip; the direct reviewer fallback must produce the artifact.)

**Pass criteria:**

```
SHIPS, DRIFTS, REVS, PR_REVS >= N - (BLOCKED_COUNT + SKIPPED_COUNT)

# XOR verifier: exactly ONE set equals N; the other is 0
if PROJECT_TYPE = "web":   QAS >= N - (BLOCKED_COUNT + SKIPPED_COUNT)  AND  VERIFIES = 0
if PROJECT_TYPE = "non-web": VERIFIES >= N - (BLOCKED_COUNT + SKIPPED_COUNT)  AND  QAS = 0

# Grill: backlog mode only
if MODE = "backlog": GRILLS >= N - (BLOCKED_COUNT + SKIPPED_COUNT)

all verdict-marker greps return empty
```

**On failure:** HALT the close-out with status `workflow-incomplete`. Write to PROGRESS.md a status block listing every missing or malformed artifact (file path + which check failed) and which item(s) they map to. Do NOT delete `.autodev-current` — the run is not finished. Resume by re-entering Phase 2 at the affected items, starting at whichever phase produced the missing artifact.

This audit is non-negotiable. "The build is green and the tests pass" is not a substitute — they would also pass for a run that silently skipped every QA and review.

## Checks

After the workflow-completeness audit passes, run the cross-cutting checks:

1. **Full build of feature branch must exit 0.** Detect the build command from AGENTS.md / CLAUDE.md, `package.json` scripts, `Makefile`, or README.
2. **Full test suite must pass.** Same detection.
3. **Doc-sync** — invoke [doc-sync.md](doc-sync.md). Writes `<run-dir>/doc-sync.md` verdict file. Verdict: PASS required (zero findings requiring human review).
4. **Run-level `verify` smoke-test** — invoke [verify.md](verify.md)'s subagent template at run scope, exercising the integrated feature branch as a whole (not per-item). Writes `<run-dir>/final-verify.md`. Verdict: PASS required, or the library escape hatch.
5. **Web/docs work:** compare against the base branch (built separately) for missing pages, broken links, regressions. Write a diff report to `<run-dir>/cross-branch-diff.md`.
6. **Update project docs if applicable:** HANDOFF.md, README, changelog. Don't invent these if they don't exist.

## Re-running QA at the run level

For web/UI work, consider re-invoking `qa` against the merged feature branch as a whole — per-item QA can miss interactions between items. See [qa.md](qa.md) for the skill invocation; scope it to the full feature surface this time.

## Close-out

Once Phase 3 is fully green:

- **Open a PR from the feature branch into the default branch** (see "Feature-branch PR" below). This is mandatory in all close-outs, regardless of mode, regardless of N.
- **Deviation roll-up:** read every `items/*-notes.md`; summarize all deviations in ≤5 bullets inside the PROGRESS.md final block. Any deviation that changed *spec intent* (not just implementation detail) also gets one row appended to `<run-dir>/UNKNOWNS.md` → Decision Review Queue with a 中文一句话.
- **Per-item quizzes + index (comprehension gate, non-blocking):** for **each IN-scope item** write `<run-dir>/items/<id>-quiz.md` — up to 5 questions on *that item*: what changed and why, the key decision + its rejected alternative, how you'd break it, how you'd verify it (each question EN + 中文, answer key at the bottom). Then write `<run-dir>/QUIZ.md` as an **index** that lists every `items/<id>-quiz.md` path (one line per item, with a one-line topic) followed by any cross-cutting questions the per-item quizzes can't cover (item interactions, run-level decisions). Append one line to `<run-dir>/UNKNOWNS.md` Decision Review Queue: `quiz pending: <run-dir>/QUIZ.md (index of N item quizzes)`. Do not block close-out on any of it — the user takes them now or at the Sunday review; misses become U-entries. (BLOCKED/SKIPPED items get no quiz.)
- Delete `.autodev-current` at the repo root
- The run dir stays in git history as the durable record
- Write a final status block to PROGRESS.md summarizing: items merged, items SKIPPED, items BLOCKED, Phase 3 findings (if any), deviation roll-up, **the quiz index (`QUIZ.md`) plus the list of per-item quiz paths**, follow-up work, **and the feature-branch PR URL**
- **End the run's final message with a next-step footer:** `Next: <exact runnable command>` (review the feature-branch PR, take the quizzes via `QUIZ.md`, or the next backlog item) — never end on a bare status.

If Phase 3 surfaces blockers — including a `workflow-incomplete` from the audit above, a `doc-sync FAIL` with unresolved findings, or a `final-verify FAIL` — do NOT open the feature-branch PR and do NOT delete `.autodev-current`. Fix or escalate first, then close out.

## Feature-branch PR (mandatory close-out step)

After all items are merged into the feature branch and Phase 3 is green, **the orchestrator MUST open a PR from the feature branch into the repo's default branch** so the user has a single review surface for the entire run.

The PR is **opened but not merged.** Auto-merging into a protected branch still requires the explicit-opt-in rule from [protected-branches.md](protected-branches.md). Open-without-merge is always safe — it gives the user a unified diff to review and the option to land it when ready.

```
DEFAULT_BRANCH=$(gh repo view --json defaultBranchRef -q .defaultBranchRef.name)
FEATURE_BRANCH=<from MASTER-PLAN.md "Feature branch:" line>

# Skip if the feature branch IS the default branch (unusual — would mean autodev
# ran directly on a protected branch, which intake.md should have prevented).
if [ "$FEATURE_BRANCH" = "$DEFAULT_BRANCH" ]; then
  echo "skipping feature-branch PR — feature branch IS the default branch"
else
  # Idempotent: if a PR already exists for this branch, update its body instead.
  EXISTING=$(gh pr view "$FEATURE_BRANCH" --json url -q .url 2>/dev/null || true)
  if [ -n "$EXISTING" ]; then
    gh pr edit "$FEATURE_BRANCH" --title "$TITLE" --body "$BODY"
  else
    gh pr create --base "$DEFAULT_BRANCH" --head "$FEATURE_BRANCH" \
      --title "$TITLE" --body "$BODY"
  fi
fi
```

**Title:** roll-up summary across all merged items. Format: `<type>: <run-slug summary>` (e.g. `feat: Phase 2 — Bing aggregator + jma view + retire TesterHome`). For backlog runs, the title summarizes the cross-cutting feature; for single-task runs (spec/plan modes), reuse the per-item ship title minus the `(<id>)` suffix.

**Body** — must contain at minimum:
- One-paragraph summary of what the run delivered
- A bulleted index of the per-item PRs that landed (Mode A) OR the rollup PR (Mode B), with their URLs and one-line summaries
- A link to the run dir (`<run-dir>/`) for the full audit trail
- Test plan section (already-run gates: pytest/lint/build/CLI smoke results from Phase 3 step 1+2)
- Review history section: P0/P1 findings fixed in flow, deferred follow-up nits
- Follow-up issues section (the unfinished/deferred items captured in the close-out summary)

**Write the URL into PROGRESS.md's final block** as `Feature-branch PR: <url>` so the user can find it from the run dir.

**Protected-base guardrail** — if for any reason the feature branch is named like a protected branch (the synthetic `autodev/<slug>-feature` naming should prevent this, but check anyway), abort the PR-create step, log the situation in PROGRESS.md, and leave the branch open without a PR. The user can open the PR manually if they want.

If the PR was opened, also record:

```
Feature branch: <name>
Feature-branch PR: <url>
Merged into protected branch: no (PR left open for user review)
```

…in the PROGRESS.md final block. Stating this explicitly — even when the no-auto-merge outcome is the default — reassures the user the guardrail held.
