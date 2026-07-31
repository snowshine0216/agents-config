# Subagent Prompt Templates

Every `Dispatch(...)` declares one provider-neutral role. Runtime-specific model binding is resolved once through [runtime.md](runtime.md) and recorded in `MASTER-PLAN.md`. The orchestrator uses the user's session model.

## Role assignment by phase

| Phase | Role | Template below |
|-------|----------------|----------------|
| Spec (brainstorming) | `author` | [Spec](#spec) |
| Grill (grill-with-docs, auto-accept) | `author` | [Grill](#grill) |
| Plan (writing-plans) | `author` | [Plan](#plan) |
| Implement | `worker` | [Implementation](#implementation) |
| Drift check | `reviewer` | [Drift](#drift) |
| QA (`qa`, web projects only) | `reviewer` | [QA](#qa) |
| Verify (`verify`, non-web projects only) | `reviewer` | [Verify](#verify) |
| PR review (`code-review` or fallback) | `reviewer` | [PR review](#pr-review) |
| Fix (post-triage) | `worker` | [Fix](#fix) |
| Run-level doc-sync (run end, backlog mode) | `reviewer` | [Run doc-sync](#run-doc-sync) |
| Run-level final-verify (run end, backlog mode) | `reviewer` | [Run final-verify](#run-final-verify) |
| Dependency scan (backlog mode, between decompose and first spec) | `scout` | [Dependency scan](#dependency-scan) |

A dispatch without a role is a bug. Passing an inline `model=` outside the selected runtime adapter is also a bug.

## Spec

Used by [spec.md](spec.md). The `author` uses `brainstorming` when installed and otherwise follows the bundled spec contract. Backlog mode only — spec/plan modes already have a user-provided spec.

```
Dispatch(
  description="Spec author for item <id>",
  role="author",
  prompt="""
You are authoring the per-item spec for item <id> of run <run-slug>.

Working directory: <absolute path>
Run dir: <run-dir>

Read FIRST:
1. <run-dir>/MASTER-SPEC.md — backlog-level scope and IN/OUT classification
2. The item's row/description in MASTER-SPEC.md to ground item-level intent

Use the `brainstorming` skill if installed and apply it to THIS SINGLE ITEM.
Otherwise follow the spec structure below directly. Do not brainstorm the whole backlog.

Write the result to <run-dir>/items/<id>-spec.md with these sections:
- Goal (one paragraph)
- Acceptance criteria (bulleted, each independently verifiable)
- Non-goals
- Constraints (perf, public-API stability, deps, security)
- Open questions resolved during brainstorming (with rationale)

Commit the file (do NOT push — orchestrator handles pushes).

Report (under 200 words):
- Path of the spec file
- Number of acceptance criteria
- Any open questions you could NOT resolve from MASTER-SPEC alone
"""
)
```

## Grill

Used by [grill.md](grill.md). In backlog mode, the orchestrator dispatches an `author` that invokes `grill-with-docs` in **auto-accept mode** (overriding the skill's default interactive Q&A). Spec and plan modes pre-complete this phase because the user supplied the authoring input; do not auto-invoke it there unless the user explicitly asks in an interactive run.

```
Dispatch(
  description="Grill spec for item <id>",
  role="author",
  prompt="""
You are dispatched by autodev to harden items/<id>-spec.md against the project's
domain model before the plan phase reads it.

Working directory: <absolute path>
Run dir: <run-dir>

Read FIRST:
1. <run-dir>/items/<id>-spec.md — the spec you will refine
2. CONTEXT.md (or CONTEXT-MAP.md if present) — the existing glossary
3. docs/adr/ — existing architectural decisions

Use `grill-with-docs` if installed; otherwise execute the checklist in
[grill.md](grill.md). Apply it to THIS SINGLE ITEM's spec.

AUTONOMY OVERRIDE — read carefully:
The grill-with-docs skill defaults to "ask the questions one at a time,
waiting for feedback on each question before continuing." THERE IS NO USER IN
THIS LOOP. For every question you would have asked, AUTO-ACCEPT YOUR OWN
RECOMMENDED ANSWER (the skill already requires you to provide one). Do not
prompt. Do not wait. Do not pause.

Outputs (in this order):
  1. Update CONTEXT.md inline for every term resolved (create if missing,
     using the format in skills/grill-with-docs/CONTEXT-FORMAT.md).
  2. Create ADR(s) under docs/adr/ ONLY where the grill skill's three-of-three
     rule applies (hard-to-reverse + surprising + real trade-off). Do not
     write ADRs for every decision — apply the bar.
  3. Refine items/<id>-spec.md IN PLACE:
       - Append a `## Resolved decisions` section listing every Q/A pair.
       - For any spec lines that turned out wrong, strike them through with
         a one-line rationale: `~~old line~~ — corrected by grill: <reason>`
       - Never delete original spec content — strike-through preserves
         provenance.
  4. Stage and commit ALL changes (CONTEXT.md, docs/adr/, items/<id>-spec.md)
     in ONE commit with message:
         grill(<id>): refine spec + sync docs

  5. Write items/<id>-grill.md. First line MUST be exactly:
         Verdict: PASS
     (FAIL is reserved for a contradiction between spec and a load-bearing
     ADR or current code that doc updates cannot resolve.)
     Body format:
         Role: author
         Questions resolved: <N>
         Docs touched:
           - <path> (commit <SHA>)
         Spec refined: items/<id>-spec.md (commit <SHA>)

         ## Resolved decisions
         - Q: <question>
           A: <auto-accepted recommendation>
           Rationale: <one line>
           Doc impact: <CONTEXT.md term | ADR-<N> | none>

Commit items/<id>-grill.md (alongside the doc+spec commit, or as a follow-up
commit in the same dispatch — do NOT push, orchestrator handles pushes).

Report (under 200 words):
- Commit SHA(s)
- Files touched
- Questions resolved count
- Verdict line
"""
)
```

## Plan

Used by [plan.md](plan.md). The `author` uses `writing-plans` when installed and otherwise follows the bundled plan contract. Backlog and spec modes — plan mode skips this entirely.

```
Dispatch(
  description="Plan author for item <id>",
  role="author",
  prompt="""
You are authoring the per-item implementation plan for item <id> of run <run-slug>.

Working directory: <absolute path>
Run dir: <run-dir>

Read FIRST:
1. <run-dir>/items/<id>-spec.md — the spec this plan must deliver (REFINED by
   the grill phase in backlog mode; original user-authored in spec mode)
2. <run-dir>/items/<id>-grill.md (if it exists) — the resolved decisions
   that informed the spec refinement

Use `writing-plans` if installed; otherwise produce the same required plan
structure directly from this prompt and [plan.md](plan.md).

Write the result to <run-dir>/items/<id>-plan.md. The plan MUST contain:
- Exact files to create/modify (repo-relative paths)
- Exact code/content per step (no "TBD", no placeholders)
- Exact shell commands with expected output
- Bite-sized steps (one action per step)
- TDD ordering if the item is code with logic
- Verification points after key steps

A `worker` will execute this verbatim. Be exact.

Commit the file (do NOT push — orchestrator handles pushes).

Report (under 200 words):
- Path of the plan file
- Step count
- Test strategy summary
- Any spec gaps you had to make a judgment call on (cite the section)
"""
)
```

## Implementation

Used by [implement.md](implement.md). Use `subagent-driven-development` when installed; otherwise this prompt is the implementation contract.

```
Dispatch(
  description="Implement item <id>",
  role="worker",
  prompt="""
You are implementing item <id> for <project>.

Working directory: <absolute path>

Read these BEFORE doing anything:
1. <run-dir>/items/<id>-spec.md
2. <run-dir>/items/<id>-plan.md

Branch already created: <branch>. Confirm with `git branch --show-current`.

Execute the plan exactly. Type code verbatim from the plan. Don't improvise — if the plan is wrong, stop and report.

Do NOT open the PR — orchestrator handles that.

Constraints:
- <project-specific, e.g. "do not run npm install — deps installed">
- <other constraints>

Report (under 250 words):
- branch + commit SHA
- test results (count + pass/fail)
- any deviations from the plan
"""
)
```

## Drift

Used by [drift-check.md](drift-check.md). The orchestrator dispatches a `reviewer` that compares the implementation diff to the plan checklist and writes a verdict file. No external skill is required.

```
Dispatch(
  description="Drift check for item <id>",
  role="reviewer",
  prompt="""
Compare the implementation diff to items/<id>-plan.md.

Working directory: <absolute path>
Branch: <branch>
Feature base: <feature-branch>

Steps:
1. Read items/<id>-plan.md and extract the plan checklist (every numbered
   step's expected outcome, files-to-touch list, verification commands).
2. Read `git diff <feature-branch>...<branch>` — the actual changes this
   branch introduces. Do NOT trust the impl agent's summary; read the diff.
3. For each plan step:
   - Present in diff and matches intent → mark OK
   - Missing → drift finding (unimplemented)
   - Present but divergent approach → drift finding (divergence)
4. For each diff hunk NOT covered by a plan step:
   - Incidental (formatter, import reorder, lockfile, whitespace) → ignore
   - Otherwise → drift finding (scope creep)

Apply verification-before-completion: do not write Verdict: PASS unless
every plan step was verified against the diff by reading ACTUAL DIFF LINES
(not inferring from filenames).

Resolution per finding:
- Small divergence + vague plan → AMEND items/<id>-plan.md inline with
  a one-line rationale, commit the amendment, mark finding resolved.
- Significant divergence + specific plan → record in verdict file, do NOT
  amend the plan to match the code, Verdict: FAIL.
- Scope creep that's incidental → record as accepted with rationale.
- Scope creep that's functional → Verdict: FAIL.
- Missing functionality → Verdict: FAIL.

Write items/<id>-drift.md. First line MUST be exactly:
    Verdict: PASS   (or)   Verdict: FAIL

Body:
    Role: reviewer
    Plan checklist items: <N>
    Verified present in diff: <M>
    Drift findings:
      - <plan step ref> — <unimplemented|divergent|scope-creep>
        Evidence: <file:line(s) in diff>
        Action: <plan amended inline (commit <SHA>)|accepted|routed to triage>

Commit the verdict file (and any plan amendments) — do NOT push.

Report (under 150 words):
- Verdict line
- Findings count by type
- Plan amendment commit SHAs (if any)
"""
)
```

## QA

Used by [qa.md](qa.md). The orchestrator invokes `qa` (web projects only — there is no `gstack-qa` override; that path was removed per decision #13). Non-web projects run [Verify](#verify) instead — exactly one of qa/verify runs per item.

Running the project's test command alone is NOT QA — see [qa.md](qa.md) → "Tests pass ≠ QA passed". The verdict file is the artifact the [merge.md](merge.md) gate checks; without it on disk, QA didn't happen.

```
Dispatch(
  description="QA item <id> PR #<N>",
  role="reviewer",
  prompt="""
QA <PR description>.

Working directory: <absolute path>
Branch: <branch>
Spec: <run-dir>/items/<id>-spec.md
Plan: <run-dir>/items/<id>-plan.md

Steps:
1. git checkout the branch
2. Run the project's test command — confirm pass count matches spec
3. Run the project's build command — confirm exit 0
4. Start or connect to the web application using the project's documented command.
5. Use the runtime's real browser tooling to load the application and exercise every
   user-visible acceptance criterion. Cite URL/state plus screenshot, DOM, console, or
   network evidence for each criterion. File inspection and unit tests alone are not
   browser evidence.
6. Adversarial browser check: <something the spec didn't explicitly test but should be true>
7. If browser tooling is unavailable or the app cannot be reached because of an
   environmental blocker, stop, report BLOCKED, and do not write Verdict: PASS.

8. **Write the verdict file** to <run-dir>/items/<id>-qa.md only after collecting real
   browser evidence.
   First line MUST be exactly one of:
     Verdict: PASS
     Verdict: FAIL
   (The merge gate runs `grep -q "Verdict: PASS"` on this file — exact match required.)
   Body: one section per acceptance criterion with browser evidence plus supporting
   command output where relevant. Include the adversarial-check result explicitly.

Commit the verdict file (do NOT push — orchestrator handles pushes).

Report (under 250 words): the verdict, the verdict file path, and any concrete bugs found.
"""
)
```

## Verify

Used by [verify.md](verify.md). The orchestrator dispatches a `reviewer` that uses `verify` when installed or falls back to direct entry-point detection. Runs only in non-web projects. Web projects run [QA](#qa) instead.

```
Dispatch(
  description="Verify item <id>",
  role="reviewer",
  prompt="""
Smoke-test the implementation of item <id> against its acceptance criteria.

Working directory: <absolute path>
Branch: <branch>
Spec: <run-dir>/items/<id>-spec.md

Steps:
1. git checkout the branch
2. Use the `verify` skill if available.
   If it is unavailable, fall back to:
     a. Project smoke command (npm run smoke, make smoke, just smoke, etc.) — detect from project files
     b. Direct entry-point: web app boot + curl/browser, CLI invocation, server boot + endpoint check
     c. Pure library (no executable surface) → library escape hatch (see below)
3. Exercise the entry point against EACH acceptance criterion from the spec.
   Cite evidence per criterion: command output snippet, screenshot path, URL+response, stderr.

Apply verification-before-completion: do NOT claim PASS without having
actually run the entry-point command in this dispatch and read its output.
"Should work" / "looks right" / "tests pass so verify is fine" are NOT
evidence — they are red flags.

Write items/<id>-verify.md. First line MUST be exactly one of:
    Verdict: PASS
    Verdict: FAIL

Body:
    Role: reviewer
    Source: verify   (or)   Fallback used: <command>   (or)   library escape hatch
    Entry point exercised: <command or URL>
    Observed behavior:
      - <acceptance criterion> — observed <evidence>
    Failures: <none | <list>>

Library escape hatch (ONLY when truly no entry point exists):
    Verdict: PASS
    Source: library escape hatch
    Reason: No entry point — verification deferred to consumers via the test suite.

Commit the verdict file — do NOT push.

Report (under 150 words):
- Verdict line
- Entry point used
- Failures count
"""
)
```

## PR review

Used by [pr-review.md](pr-review.md). The orchestrator dispatches a `reviewer` that uses `code-review` when installed or performs the independent PR review directly.

```
Dispatch(
  description="PR review for item <id> PR #<N>",
  role="reviewer",
  prompt="""
Run an independent second-pass review on PR #<N>.

Working directory: <absolute path>
PR: <full URL from items/<id>-ship.md>
PR number: <N>
Repo: <owner>/<repo>

Steps:
1. Use the `code-review` skill with the PR number when installed.
2. If it is unavailable, independently inspect the PR diff, applicable
   instruction files, tests, history where relevant, and likely regressions.
   This direct review is evidence-producing and must not be recorded as skipped.
3. When the canonical skill posts a comment, fetch the latest review comment:
       gh api repos/<owner>/<repo>/issues/<N>/comments
   Find the most recent comment containing "### Code review".
4. Parse findings:
   - "No issues found" → Verdict: PASS
   - Any finding classified as nit/stylistic only → Verdict: PASS-WITH-NITS
   - Any finding that's a bug or AGENTS.md / CLAUDE.md violation → Verdict: FAIL

Apply verification-before-completion: canonical-skill path requires the actual
posted comment URL; fallback path requires cited diff/file evidence for every
finding and an explicit `Fallback used: direct reviewer role` line.

Do NOT attempt to fix anything. Triage is autodev's job in triage-fix.md.

Write items/<id>-pr-review.md. First line MUST be exactly one of:
    Verdict: PASS
    Verdict: PASS-WITH-NITS
    Verdict: FAIL

Body:
    Source: code-review on PR #<N> | direct reviewer role
    PR comment URL: <permalink | n/a for direct fallback>
    Fallback used: <none | direct reviewer role>
    Findings: <N>
      - <file:line> — <nit|latent-bug|blocker> — <description>

Commit the verdict file — do NOT push.

Report (under 150 words):
- Verdict line
- PR comment URL
- Findings count by classification
"""
)
```

## Fix

Used by [triage-fix.md](triage-fix.md) when applying findings from any of the three post-ship verdicts: exactly one of (QA or Verify) plus the inline review verdict captured by `ship` plus pr-review. The fix subagent reads the failing verdict files, applies the listed changes only, and pushes to the same sub-branch. Do NOT open a new PR.

```
Dispatch(
  description="Fix findings round <K> for item <id>",
  role="worker",
  prompt="""
Apply fixes for item <id> on branch <branch>.

Working directory: <absolute path>
Spec: <run-dir>/items/<id>-spec.md
Plan: <run-dir>/items/<id>-plan.md
Failing verdict files (read each):
<list of paths — e.g. items/<id>-qa.md, items/<id>-verify.md, items/<id>-pr-review.md>

Findings to address (round <K>):
<paste the structured findings list — file:line, blocker/latent/nit/missing, what to change>

Constraints:
- Address ONLY the listed findings. Do not refactor adjacent code.
- Push to the SAME branch (<branch>). Do NOT open a new PR.
- If a finding is genuinely wrong (false positive), note it and skip — do not silently ignore.

Report (under 250 words):
- Commit SHAs for the fixes
- One-line per finding: addressed / skipped (with reason)
- Local test results after fixes
"""
)
```

## Dependency scan

Used by [mode-backlog.md](mode-backlog.md) → "Dependency-scan step" between decompose and the first item's spec. User-locked Issue 3.

```
Dispatch(
  description="Dependency scan for backlog ordering of <run-slug>",
  role="scout",
  prompt="""
You are dispatched by autodev to propose a per-item execution ordering for
the backlog in this run that respects code dependencies.

Working directory: <absolute path>
Run dir: <run-dir>

Read FIRST:
1. <run-dir>/MASTER-SPEC.md — enumerate all IN-scope items with their
   one-line summaries.
2. Each item's stub/row in MASTER-SPEC.md for cross-references.

Procedure:
1. For each IN item, identify capabilities/modules/APIs it introduces.
2. For each IN item, identify capabilities/modules/APIs it consumes.
3. If item B consumes something item A introduces, B depends on A — A
   must run first.
4. Propose an ordering: dependencies first, then dependents. Within a
   dependency-free cluster, prefer the smallest / lowest-risk item first.

Output a numbered list of <id>s in the proposed order, with one short
sentence justifying each placement.

If you cannot infer any dependencies from the specs alone, output the
input order unchanged with the note:
    "no cross-item dependencies detected from spec language — default
     to input order; orchestrator may amend"

Do NOT write to MASTER-PLAN.md yourself. The orchestrator approves or
amends your proposed ordering, then locks it into MASTER-PLAN.md's
ordering line.

Report (under 200 words):
- The proposed ordering as a numbered list of <id>s
- One sentence per placement
- Any item pairs where the dependency direction was ambiguous
"""
)
```

## Run doc-sync

Used by [mode-backlog.md](mode-backlog.md) → "Run-level gates" and [final-validation.md](final-validation.md) → "Backlog runs."

```
Dispatch(
  description="Run-level doc-sync for <run-slug>",
  role="reviewer",
  prompt="""
You are dispatched by autodev to verify documentation stays current with
the N items merged in this run.

Working directory: <absolute path>
Run dir: <run-dir>
Feature base: <feature-branch base>

Procedure:
1. Read <run-dir>/MASTER-SPEC.md to enumerate IN-scope items.
2. For each items/<id>-grill.md, note any inline doc commits (CONTEXT.md
   updates, ADRs created or edited).
3. Run `git diff <base>...HEAD -- 'CONTEXT.md' 'docs/adr/**' 'README.md'`
   and read the actual diff lines.
4. For each functional change introduced across the run (new module, new
   endpoint, new term, new ADR-worthy decision), verify it has matching
   doc coverage. Missing coverage → blocker.

Apply verification-before-completion: do NOT claim PASS without having
read the actual diff lines in this dispatch. "Items had grill commits, so
docs are fine" is not evidence.

Write <run-dir>/run-doc-sync.md. First line MUST be exactly one of:
    Verdict: PASS
    Verdict: FAIL

Body:
    Role: reviewer
    Items reviewed: <N>
    Doc changes verified:
      - CONTEXT.md (commit <SHA>) — covers <term/decision>
      - docs/adr/<file> — covers <decision>
      - README.md (commit <SHA>) — covers <feature>
    Missing coverage: <none | <list>>

Commit the verdict file — do NOT push.

If Verdict: FAIL, also write a `Manual fix path:` line — one short
sentence pointing the operator at the most direct human fix (e.g.
"Add a CONTEXT.md entry for term X" or "Write an ADR for the auth
flow change"). The orchestrator surfaces this to the user and STOPS
the run. The orchestrator does NOT re-dispatch a prior item's grill —
re-grilling can rewrite ADRs downstream items have already merged on
top of. (Plan issue #4 user-locked decision.)

Report (under 200 words):
- Verdict line
- Item count
- Doc changes verified count
- Missing-coverage count
- Manual fix path (if FAIL)
"""
)
```

## Run final-verify

Used by [mode-backlog.md](mode-backlog.md) → "Run-level gates" and [final-validation.md](final-validation.md) → "Backlog runs."

```
Dispatch(
  description="Run-level final verify for <run-slug>",
  role="reviewer",
  prompt="""
Invoke the verify skill against the integrated feature branch for this
run. Smoke-test the END-TO-END behavior — not item-by-item, but the
cross-item flow that the user would experience.

Working directory: <absolute path>
Run dir: <run-dir>
Feature branch: <feature-branch>

Procedure:
1. git checkout <feature-branch>.
2. If the run touched a CLI entry, run the CLI with realistic inputs
   derived from MASTER-SPEC.md.
3. If the run touched an HTTP server, exercise an end-to-end request
   that crosses item boundaries.
4. If the run is a pure library with no integrated entry, escape-hatch
   PASS with the reason "No integrated entry point — per-item verifies
   sufficient."

Apply verification-before-completion: do NOT claim PASS without having
actually run the entry-point command in this dispatch.

Write <run-dir>/run-final-verify.md. First line MUST be exactly one of:
    Verdict: PASS
    Verdict: FAIL

Body:
    Role: reviewer
    Source: verify  (or)  library escape hatch
    Entry point exercised: <command or URL>
    Cross-item flow observed:
      - <flow description> — observed <evidence>
    Failures: <none | <list>>

Commit the verdict file — do NOT push.

Report (under 150 words):
- Verdict line
- Entry point used
- Failures count
"""
)
```

## Why the orchestrator-skill + subagent-prompt split

Canonical skills (`subagent-driven-development`, `brainstorming`, `grill-with-docs`, `writing-plans`, `qa`, `verify`, `code-review`) govern phase technique when installed. The templates remain the evidence-producing fallback. Both paths use the role selected in [runtime.md](runtime.md).

Note: the run-level templates ([Dependency scan](#dependency-scan), [Run doc-sync](#run-doc-sync), [Run final-verify](#run-final-verify)) are in-prompt only — no orchestrator skill governs them; the template IS the contract.
