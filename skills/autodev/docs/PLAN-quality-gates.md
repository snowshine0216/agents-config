# Autodev Enhancement Plan — Quality Gates

Status: **draft, awaiting approval to apply**
Owner: snow
Date: 2026-05-21

## Goals

1. **Guarantee code quality** — every merged item has been independently reviewed twice (in-flow + on the PR) and behaviorally verified.
2. **Guarantee no plan→impl drift** — every implementation is compared against its plan before review; deviations are surfaced as findings, not silently absorbed.
3. **Ensure docs stay up to date** — domain glossary (`CONTEXT.md`) and decision records (`docs/adr/`) are refined inline during the loop, and a final doc-sync gate refuses to merge if relevant docs lag the code.

## Confirmed decisions

| # | Decision | Locked answer |
|---|----------|---------------|
| 1 | Grill scope | Always in **backlog** mode after spec; skipped in spec/plan modes (user authored). |
| 2 | Grill interaction | **Auto-accept the skill's own recommended answer** for each question (the skill says "provide your recommended answer"); never prompt the user. Write doc updates first, then refine `items/<id>-spec.md`, then commit, then continue. |
| 3 | Review topology | **Option B** — drop autodev's separate `superpowers:requesting-code-review` dispatch. `/ship`'s built-in pre-landing + adversarial review (steps 8+9) IS the in-flow review and writes `items/<id>-review.md`. `/code-review` runs as a second-pass `<id>-pr-review.md` on the open PR. |
| 4 | Ship/QA primary | `/ship` and `/qa` become primary. `gstack-ship` / `gstack-qa` become project-specific overrides. Bare `gh pr create` / project test command remain as last-resort fallbacks. |
| 5 | Verification discipline | Cite `superpowers:verification-before-completion` at every `phase-gate.md` check. Each `TaskUpdate(completed)` must follow a fresh verification command **run in the same message** as the completion mark. |

## Updated Phase 2 loop (per item)

```
spec  ─►  grill  ─►  plan  ─►  branch  ─►  impl  ─►  drift  ─►  ship
                                                                  │
                                                                  ▼
                                          ┌────────┬────────┬────────────┐
                                          │   qa   │ verify │ pr-review  │   review = /ship's built-in
                                          │ (/qa)  │(/verify)│(/code-review)│   output → <id>-review.md
                                          └───┬────┴───┬────┴──────┬─────┘
                                              └────────┼───────────┘
                                                       ▼
                                              triage-fix  ◄──┐
                                               │             │
                                               │ any FAIL?   │
                                               │   yes ──────┘  fix on branch,
                                               │                re-dispatch ONLY
                                               │                the failed verifiers
                                               │   no
                                               ▼
                                             merge
```

**Loop exit contract** — merge gate proceeds only when **all four** verdict files exist and say PASS / PASS-WITH-NITS with zero blockers:
- `items/<id>-qa.md` → `Verdict: PASS`
- `items/<id>-verify.md` → `Verdict: PASS`
- `items/<id>-review.md` → `Verdict: PASS` or `PASS-WITH-NITS`
- `items/<id>-pr-review.md` → `Verdict: PASS` or `PASS-WITH-NITS`

Plus the existing four: `<id>-spec.md`, `<id>-plan.md` (or skip markers), `<id>-grill.md` (backlog mode), `<id>-drift.md`, `<id>-ship.md`.

## Per-phase task graph (updated)

| Task | blockedBy | Notes |
|------|-----------|-------|
| `<id>-spec` | — | existing |
| `<id>-grill` | `<id>-spec` | **NEW**; skipped task in spec/plan modes |
| `<id>-plan` | `<id>-grill` | existing; now reads the refined spec |
| `<id>-branch` | `<id>-plan` | existing |
| `<id>-impl` | `<id>-branch` | existing |
| `<id>-drift` | `<id>-impl` | **NEW**; refuses to proceed if drift is unjustified |
| `<id>-ship` | `<id>-drift` | existing; rewired to `/ship` |
| `<id>-qa` | `<id>-ship` | existing; rewired to `/qa` |
| `<id>-verify` | `<id>-ship` | **NEW** |
| `<id>-review` | `<id>-ship` | existing; verdict file now produced by `/ship`'s built-in review |
| `<id>-pr-review` | `<id>-ship` | **NEW** |
| `<id>-fix` | `<id>-qa`, `<id>-verify`, `<id>-review`, `<id>-pr-review` | existing; now consumes 4 verdicts |
| `<id>-merge` | all of the above | existing; gate extended |

## Phase 3 (final validation) — additions

- **doc-sync**: `git diff <base>...HEAD -- 'CONTEXT.md' 'docs/adr/**' 'README.md'` cross-checked against the new functionality. Flags missing doc updates as blockers, not warnings.
- **Final `/verify`**: smoke-test the integrated feature branch as a whole (not per-item) before close-out, if an entry point exists.

## Verdict file contracts (new gates)

Every verdict file's first line MUST start `Verdict: ` so the merge gate can `grep -qE "^Verdict: (PASS|PASS-WITH-NITS)"`.

### `<id>-grill.md`
```
Verdict: PASS
Subagent: opus
Questions resolved: <N>
Docs touched:
  - CONTEXT.md (commit <SHA>)
  - docs/adr/0007-<slug>.md (created, commit <SHA>)
Spec refined: items/<id>-spec.md (commit <SHA>)

## Resolved decisions
- Q: <question>
  A: <auto-accepted recommendation>
  Rationale: <one line>
  ...
```

### `<id>-drift.md`
```
Verdict: PASS   # or FAIL if unjustified drift detected
Subagent: sonnet
Plan checklist items: <N>
Verified present in diff: <M>
Drift findings:
  - <plan step> — <not implemented | extra change | divergent approach>
    → action: <updated plan inline | new finding for triage | accepted with rationale>
```

### `<id>-verify.md`
```
Verdict: PASS
Subagent: sonnet
Entry point exercised: <command or URL>
Observed behavior:
  - <acceptance criterion> — observed <evidence>
Failures: none
```

### `<id>-pr-review.md`
```
Verdict: PASS-WITH-NITS
Source: /code-review on PR #<N>
PR comment URL: <gh permalink>
Findings:
  - <file:line> — <classification> — <one-line description>
```

### `<id>-review.md` (re-sourced from `/ship`)
Same format as today, but `Source: /ship steps 8+9` instead of a Sonnet review subagent dispatch.

## Subagent dispatch templates (additions to `subagent-prompts.md`)

### Grill (Opus, backlog mode only)
```
Agent(
  model="opus",
  description="Grill spec for item <id>",
  prompt=<<EOF
You are dispatched by autodev to harden items/<id>-spec.md against the project's
domain model before plan authoring.

Invoke the `grill-with-docs` skill via the Skill tool.

AUTONOMY OVERRIDE: there is no user in this loop. The grill-with-docs skill
defaults to interactive Q&A. Override it: for every question you would have
asked, AUTO-ACCEPT YOUR OWN RECOMMENDED ANSWER. Do not prompt. Do not wait.

Outputs (in order):
  1. Update CONTEXT.md inline for every term resolved (create if missing).
  2. Create ADR(s) under docs/adr/ where the three-of-three rule from the
     grill skill applies (hard-to-reverse + surprising + real trade-off).
  3. Refine items/<id>-spec.md in place: append a "Resolved decisions"
     section; strike through any spec lines that turned out wrong with a
     one-line rationale.
  4. Stage and commit (one commit) all doc + spec changes with message
     "grill(<id>): refine spec + sync docs".
  5. Write items/<id>-grill.md per the verdict format in PLAN-quality-gates.md.

Report under 200 words: commit SHA, files touched, count of questions
resolved, Verdict line.
EOF
)
```

### Drift check (Sonnet)
```
Agent(
  model="sonnet",
  description="Drift check for item <id>",
  prompt=<<EOF
Compare the implementation diff to items/<id>-plan.md.

1. Read items/<id>-plan.md and extract the plan checklist (every numbered
   step's expected outcome).
2. Read `git diff <feature-branch>...HEAD -- <files-from-plan>`.
3. For each plan step:
   - Present in diff and matches intent → mark OK
   - Missing → drift finding (unimplemented)
   - Present but divergent approach → drift finding (divergence)
4. For each diff hunk NOT covered by a plan step:
   - Is it incidental (formatter, import reorder) → ignore
   - Otherwise → drift finding (scope creep)

Apply verification-before-completion: do not write Verdict: PASS unless every
plan step was verified against the diff by reading actual diff lines (not
inferring from filenames).

Write items/<id>-drift.md per the verdict format. Verdict: FAIL if any
finding is unjustified; PASS only when every finding has been (a) reflected
back into items/<id>-plan.md as an inline amendment OR (b) accepted with a
written rationale.

Report under 150 words.
EOF
)
```

### PR review (Sonnet, dispatches the /code-review command)
```
Agent(
  model="sonnet",
  description="PR review for item <id>",
  prompt=<<EOF
Invoke the /code-review slash command against PR #<N> (the one opened in
items/<id>-ship.md).

Wait for it to complete and post its comment. Then:
1. Fetch the posted comment via `gh api repos/<owner>/<repo>/issues/<N>/comments`.
2. Parse findings (count, classifications).
3. Write items/<id>-pr-review.md per the verdict format in
   PLAN-quality-gates.md. Verdict: PASS if no issues found; PASS-WITH-NITS
   if issues are nits only; FAIL if any high-confidence bug.

Do NOT fix anything. Triage is autodev's job in triage-fix.md.

Report under 150 words: PR URL, comment URL, finding count by classification,
Verdict line.
EOF
)
```

### Verify (Sonnet, runs /verify)
```
Agent(
  model="sonnet",
  description="Verify item <id>",
  prompt=<<EOF
Invoke the /verify skill against the sub-branch for item <id>. Smoke-test the
feature by running the actual app/CLI/server entry point and observing behavior
against items/<id>-spec.md acceptance criteria.

Apply verification-before-completion: do not claim PASS without having actually
run the entry point and read its output in this message.

Write items/<id>-verify.md per the verdict format. Verdict: PASS only when
every acceptance criterion was observed working with cited evidence (command
output, screenshot path, URL response). Verdict: FAIL otherwise.

If no entry point exists (pure library), write Verdict: PASS with a one-line
note "No entry point — verification deferred to consumers."

Report under 150 words.
EOF
)
```

## File-by-file change list

### New refs in `autodev/references/`

| File | Purpose |
|------|---------|
| `grill.md` | Phase 1.5 mechanics; auto-accept override; per-mode behavior; verdict file format; red flags. |
| `drift-check.md` | Phase 4.5 mechanics; how to derive the plan checklist; how to classify drift; when to amend plan inline vs. push to triage. |
| `verify.md` | Post-ship behavioral verification; `/verify` invocation; entry-point detection; pure-library escape hatch. |
| `pr-review.md` | Dispatches `/code-review`; parses the gh comment back into a verdict file. |
| `doc-sync.md` | Phase 3 doc-delta check; diff CONTEXT.md / docs/adr / README vs. functional changes; what counts as missing-doc-as-blocker. |

### Edits to existing files

| File | Edit |
|------|------|
| `SKILL.md` | Required-skill table grows from 6 to 10 rows; state-machine diagram redrawn; task-graph table grows; instruction-priority section unchanged. |
| `phase-gate.md` | New opening section quoting `verification-before-completion`'s iron law. New gate rows for grill / drift / verify / pr-review. |
| `merge.md` | Pre-merge gate now checks 4 verdict files (qa, verify, review, pr-review) plus grill + drift + ship. Existing protected-base check unchanged. |
| `ship.md` | Replace gstack-ship primary with `/ship` primary; gstack-ship becomes override; bare `gh pr create` stays as last fallback. Document that `/ship`'s built-in review (steps 8+9) IS the autodev review phase — orchestrator captures `/ship`'s review output into `items/<id>-review.md`. |
| `qa.md` | Replace gstack-qa primary with `/qa` primary; gstack-qa becomes override; bare test-command as last fallback. |
| `review.md` | Repurposed: no longer dispatches `requesting-code-review`. Documents how `/ship`'s built-in review gets captured into the verdict file format, and what to do if `/ship` is not the active ship tool (then dispatch `requesting-code-review` as a fallback so the verdict file still exists). |
| `triage-fix.md` | Loop body now consumes 4 verifier verdicts. Re-dispatch only the verifiers that failed (not all four). Loop exit: all four PASS / PASS-WITH-NITS. |
| `subagent-prompts.md` | Add Grill / Drift / Verify / PR-review templates above. Drop the `requesting-code-review` review-subagent template (no longer dispatched). |
| `red-flags.md` | New rationalizations: "spec looks clean, skip grill"; "diff matches plan vaguely, skip drift"; "/ship already reviewed, skip pr-review"; "tests pass, skip verify". |
| `decompose.md` | PROGRESS.md gains columns: Grill, Drift, Verify, PR-Review (4 new). Evidence cells point to verdict files. |
| `cost-budget.md` | Add per-mode cost lines for: 1 Opus grill subagent per item (backlog only), 1 Sonnet drift / verify / pr-review per item. Remove the `requesting-code-review` line (no longer dispatched). |
| `intake.md` | No change — mode detection unaffected. |
| `final-validation.md` | Add doc-sync + final `/verify` smoke-test steps. |
| `resumability.md` | Add the 4 new verdict files to the "what to look for on resume" matrix. |
| `stop-conditions.md` | Add `/verify` and `/code-review` availability checks. If `/verify` is not installed, autodev falls back to running the project's smoke command (or skips with a documented reason in `<id>-verify.md`, Verdict: PASS, body: "/verify unavailable"). |

## Open issues / risks

1. **`/verify` skill source unknown.** It appears in the session's skill list but has no SKILL.md file in `~/.claude/skills/` or the plugin cache I searched. If it's a built-in or comes from a plugin not yet installed on the user's target machines, `verify.md` must include a clear unavailability path (fall back to the project's smoke command; never silently skip with a fake PASS).
2. **`/qa` is web-only.** The qa skill explicitly says CLI/library projects should use `/ship`'s test step instead. For non-web items, `qa.md` must downgrade to the test command path without producing a fake PASS verdict.
3. **`/ship` review output capture.** `/ship` steps 8+9 produce review findings inside its own subagent reports. We need to verify those findings are readable from a known location after `/ship` returns (PR body? a temp file? stdout?). If not, autodev's `ship.md` wrapper must capture them deterministically — possibly by post-processing `/ship`'s output, or by writing the verdict from the orchestrator immediately after `/ship` exits using whatever `/ship` returned. **This is the biggest unknown and should be validated before applying.**
4. **`/code-review` requires an open PR.** Already true today — pr-review fires after ship. No issue.
5. **Token cost.** Backlog-mode per item adds 1 Opus (grill) + 3 Sonnet (drift, verify, pr-review) dispatches on top of the existing 4 (spec, plan, impl, review). Cost-budget table needs updating; warn user upfront in intake when N ≥ 5 items.
6. **`/ship`'s adversarial review (step 9) can demand fixes.** Today autodev's flow assumes ship → QA → triage-fix. If `/ship` itself blocks on its adversarial review and refuses to push, autodev's `ship.md` wrapper must surface that as a finding and route through triage-fix BEFORE the PR is opened — not after. This is a phase ordering change worth a one-line note in `ship.md`.

## Approval checklist

Before applying:
- [ ] User confirms option B (review topology) — **done in this turn**
- [ ] User confirms `/ship` review-output capture approach (issue 3 above) — **pending**
- [ ] User confirms `/verify` fallback behavior for environments without it (issue 1) — **pending**

## Apply order (once approved)

1. New refs (5 files): grill.md, drift-check.md, verify.md, pr-review.md, doc-sync.md
2. Edit subagent-prompts.md (add 4 templates, drop 1)
3. Edit triage-fix.md (4-verifier loop)
4. Edit ship.md, qa.md, review.md (rewire to /ship and /qa)
5. Edit merge.md, phase-gate.md (gate additions)
6. Edit red-flags.md, decompose.md, cost-budget.md, final-validation.md, resumability.md, stop-conditions.md
7. Edit SKILL.md last (table + diagram + task graph reflect everything above)
