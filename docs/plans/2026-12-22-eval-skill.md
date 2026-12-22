# Plan · One self-contained `eval` skill

Status: **accepted by the owner, 22 December 2026.** Node templates first. Phoenix is the default trace platform. All four PRs and one follow-up are merged (#38 through #42).

Replaces `docs/plans/2026-12-21-eval-workflow-2ab.md` (stale).

## Problem

How might we let an agent build a trustworthy eval framework in *any other* project, by following one skill that the owner can read end to end?

The first attempt did not do this:

- `skills/eval/SKILL.md` told the agent to load upstream skills that were never installed.
- Claude has no `~/.claude/skills/eval` link, so it could not load the skill at all.
- `scripts/eval/suite.mjs` only tests a hardcoded customer/orders join. It is a fixture, not a tool.
- Four `scripts/trust-loop/eval-*.mjs` files guess intent from prompt wording. Eval has no functional tie to trust-loop. The files sit there because the prompt router does.

## Intent

| | |
|---|---|
| Outcome | One folder, `skills/eval/`, that guides an agent to plan, then build, an eval framework in another project |
| User | The owner, and any agent working in the owner's other repositories |
| Success | In a repo with no evals, "eval the SQL generator" gives a plan that passes validation. After approval, the agent builds a suite that catches a known defect, accepts a valid alternative, and runs without `~/.agents` |
| Constraints | No writes to the target project before approval. No paid calls without separate approval |
| Out of scope | Guessing intent from prompt wording |

## Design

**Upstream supplies the eval method. We supply the workflow and the deterministic checks.**

```text
skills/eval/
  SKILL.md               only entry point: workflow, rules, which reference to read when
  agents/openai.yaml     Codex metadata, implicit invocation allowed
  references/
    upstream/            eight specialists plus review-loop.md, text unchanged
      LICENSE            Apache-2.0
      manifest.json      repository, pinned commit, source path and SHA-256 of each file
    guide/               ours: the owner's course notes, organised by decision
      choosing-evals.md  error-analysis-and-rubrics.md  judges.md  agents-and-traces.md
    contracts.md         ours: plan, rubric, case, trace and result formats
  scripts/
    inspect.mjs  check-plan.mjs  scaffold.mjs  check-suite.mjs
  templates/
    rubric.md  judge-prompt.md
    node/                files that scaffold.mjs copies into the target project
```

### Alternatives considered

| Option | Why not |
|---|---|
| Install the nine upstream skills beside an entry skill | Up to ten skills compete for the same request, and the content is spread over ten folders |
| Rewrite everything into one `SKILL.md` | About 10,500 words load every time, we may distort the method, and each upstream update is a manual merge |
| Guidance only, no scripts | Simplest, but plan quality and completion would rest on the LLM's word |

### Copying upstream

- Source: `https://github.com/ai-evals-course/evals-skills` at `80d5f7b0127c7572ed9e9339937adbfd7240ffeb`.
- Each `<name>/SKILL.md` becomes `<name>.md`, so clients cannot list it as a separate skill. `error-discovery.md` links to `review-loop.md`, so both stay in the same folder.
- `evals-start` is left out. It is only a routing table, and `SKILL.md` takes over that job.
- Upstream files name each other as skills to load. `SKILL.md` maps every name to its local file and says its own rules win on conflict.
- To update, replace the files and manifest, review the diff, then rerun the tests.

### Workflow in `SKILL.md`

| Step | LLM decides | Script enforces |
|---|---|---|
| 1. Inspect | What the capability is and who relies on it | `inspect.mjs` reports facts, read-only |
| 2. Find failures | Which failures matter, using real outputs and the owner's examples | The plan must state where each failure came from |
| 3. Plan | Cases, pass/fail rules, evaluator choice | `check-plan.mjs` rejects incomplete plans |
| 4. Approve | Nothing. The owner decides | `scaffold.mjs` accepts only the plan digest it is given |
| 5. Build | Project-specific check code and adapter | `scaffold.mjs` creates the fixed parts |
| 6. Prove | How to fix a weak check | `check-suite.mjs` tests the suite itself |
| 7. Report | Explanation and next experiment | The project's own report command computes counts and verdict |

- **No evals yet:** steps 1 to 7.
- **Evals exist, "run them":** use the project's own command. No planning or building.
- **"Can I trust these evals?":** inspect, then follow `eval-audit.md`. Read-only.
- **Unclear target:** ask one question. Never fall through to a feature build.

### Script contracts

All scripts are offline, use only Node's standard library, print JSON, and exit 0 for pass, 1 for fail, 2 for bad input or missing evidence.

**`inspect.mjs --project DIR`** reports languages, test runner, existing eval and test commands, possible recordings, and the Git revision. It never chooses a target, runs project code or prints file contents.

**`check-plan.mjs < plan.json`** reads standard input, so planning writes nothing to the project. It prints problems, a readable plan and a SHA-256 digest. It rejects a plan unless:

- the capability, the decision it informs, and exclusions are named;
- every failure mode has an origin (`observed`, `owner-stated` or `suspected`) and a binary pass/fail rule;
- every failure mode has a case that should fail, a valid neighbour that should pass, and an evaluator;
- every failure mode has a rubric that is complete enough for its evaluator (see Rubrics);
- cases cover the final outcome, and also the component where the failure starts when that can be observed;
- case IDs are unique and every reference resolves;
- each evaluator is `code`, `human` or `judge`. A judge must say why code cannot decide, and follows the gates under Judges;
- hard ceilings are stated for spend, calls, retries and time per request. The live budget defaults to zero.

**`scaffold.mjs --project DIR --digest SHA < plan.json`** revalidates the plan and refuses if the digest differs from the approved one. It creates new files only, and refuses overwrites and linked paths. The digest proves the plan did not change after approval. It does not prove that a person approved it, so `SKILL.md` still requires an explicit yes.

**`check-suite.mjs --project DIR`** checks that the suite can fail:

1. Each evaluator rejects its known-bad output and accepts its valid alternative.
2. The report is not green when a result is removed, duplicated, skipped or unknown, or when there are no cases.
3. Every rubric is still complete, and labels made under an older rubric version are reported as stale.
4. Traces used as evidence are complete (see Traces).

### What lands in the target project

```text
evals/
  plan.json       approved plan
  cases.jsonl     cases with stable IDs
  rubrics/        one versioned Markdown rubric per failure mode
  controls/       known-bad and valid outputs for each evaluator
  recordings/     approved, sanitized traces that replay reads
  labels.jsonl    human labels, append only
  judges/         judge verdicts on labelled traces
  results/        one line per result of a run, ignored by Git
  evaluators/     one check per failure mode
  trace.mjs       records what happened, one event per line
  import-traces.mjs  only with a platform: converts exported traces and labels
  run.mjs         adapter to the real capability, enforces ceilings, writes one result per case
  metrics.mjs     agreement and judge metrics
  report.mjs      compares expected and actual IDs, prints counts and verdict
  traces/         traces of local runs, ignored by Git
```

If the project already has an eval folder or format, the agent follows it and scaffolds only missing parts. The verdict is `PASS`, `FAIL` or `UNPROVEN`. Missing evidence is always `UNPROVEN`. The suite has no dependency on `~/.agents`.

### Rubrics

The template keeps the structure of the owner's `rubric_template.md`: name, version, owner, observable definition, PASS, FAIL, edge cases, examples, what to ignore, changelog.

- `scaffold.mjs` writes version 0.1 from the approved plan. After that the Markdown file is the only source, so people can edit it directly.
- Headings, version, labels and the examples table are fixed, so scripts can check them.
- **Code evaluators** need a definition, PASS and FAIL rules, and one example of each label.
- **Human and judge evaluators** need the full rubric: at least two examples per label including a borderline one, edge cases, what to ignore, an owner and a changelog.
- Every label stores its rubric version. A version bump marks older labels as stale until someone confirms or relabels them.
- **Copyright:** the course repository has no license file. We write our own wording for the same fields, credit the course, and do not copy its text or worked example.

### Traces

**Record at the boundaries, save the start before the work, and never let a parse step hide the raw reply.**

`trace.mjs` appends JSON lines to a local file:

```json
{"event":"start","trace":"t1","span":"s2","parent":"s1","kind":"model","name":"write-sql","at":"...","input":{}}
{"event":"end","trace":"t1","span":"s2","status":"ok","at":"...","output":{},"usage":{}}
```

| Record | Why |
|---|---|
| Start and end as separate events | A start with no end shows a crash or timeout, so failures stop being silent |
| Session, turn, trace, span and parent IDs | Rebuilds multi-turn and multi-agent flows, including handoffs |
| Raw model reply first, parsing as its own span | An unreadable reply cannot be logged as a success |
| Each retry as its own span | Shows hidden cost and unstable output |
| Tool inputs, outputs and errors, plus retrieved document IDs | Needed for tool and groundedness checks |
| Final delivered answer and actual end state | Outcome is graded before the path |
| Code, prompt, model and settings versions | Makes two runs comparable |
| Tokens, cost, latency, guardrail actions | Checks ceilings. Unknown is recorded as unknown, never zero |

- **Start in the eval harness.** `run.mjs` wraps the capability and any injectable model or tool client, with no product change. If that cannot see enough, the plan lists the product files to instrument, and that needs separate approval.
- **Wrap few places:** the user entry point, the one function that calls the model, the tool dispatcher, and final delivery. `AsyncLocalStorage` carries the parent ID.
- **Reuse what exists.** If the project already has OpenTelemetry, Langfuse, Phoenix or a usage table, use it instead of adding a second tracer.
- **Protect content.** Traces stay local and out of Git. Fields are allowlisted by the plan's `tracing.record` (dotted names, may be empty), so the owner approves what is saved and, with Phoenix, sent. Secrets and hidden reasoning are never recorded. Shortened text keeps its original length, the hash of the full text and a truncation flag.
- **Check completeness.** Every start has an end, every parent exists, versions are present, and the trace count matches an independent count such as usage rows. Otherwise the evidence is `UNPROVEN`.
- **Replay for free.** Recorded replies can be graded again offline. This tests the evaluators, not whether the live system still behaves the same way.

Tutor shows the need: `backend/src/brain/call.ts` records a model call as `ok` before the reply is parsed. When parsing fails, the usage row still looks successful, and nothing links it to its retry.

### Trace platform

**Projects that want monitoring send OpenTelemetry to a self-hosted Phoenix. Small projects and offline tests use the local `trace.mjs` file.** The skill supports a platform but never requires one, and the plan states which mode is used.

```text
app (dev / prod) -> OpenTelemetry -> Phoenix: view, monitor, label
                                        | export labelled traces
                                        v
                          evals/: cases, rubrics, checks
```

- **Why Phoenix:** one container with SQLite or Postgres, and labelling and retention are free when self-hosted. Langfuse remains the alternative when review queues matter more. It needs four storage services, and retention is a paid feature.
- **Why OpenTelemetry:** both platforms accept it, so the application code is not tied to one vendor.
- **One evidence format.** `import-traces.mjs` converts a Phoenix export into the format above. Evaluators, completeness checks and reports work the same in both modes.
- **Production instrumentation changes product code.** The plan lists the files, and it needs separate approval.

**Phoenix setup rules** (from its docs, read 22 December 2026. Sending, export and import were tried against a local Phoenix 23.2.0 with and without authentication. API keys worked. Hand labelling in the web page remains untested)

| Topic | Rule |
|---|---|
| Node | `@arizeai/phoenix-otel` sends traces and needs Node 22.15 or later. `@arizeai/phoenix-client` reads spans and span annotations |
| Dev and prod | One project each, for example `my-app-dev` and `my-app-prod` |
| Labels | One categorical annotation per rubric, PASS or FAIL, with the explanation field for the note. No version field was found, so the version goes in the name, as `<failure-mode-id>-v<MAJOR.MINOR>`: `wrong-join-v0.1` |
| Label level | Label the root span. A client call for reading trace or session annotations was not found |
| Security | Authentication is **off by default**. Turn it on, set `PHOENIX_SECRET`, change the default admin password and create API keys before any real data |
| Outbound data | Web analytics are on by default. Set `PHOENIX_TELEMETRY_ENABLED=false` |
| Masking | `OPENINFERENCE_HIDE_*` settings are documented, but prove them with a planted test value before relying on them |
| Monitoring | Charts cover errors, latency, tokens, cost and label scores. No alerting was found, so production alerts need another tool |

**Keeping and labelling production traces**

1. Keep dev and prod apart: separate projects, or separate instances for sensitive data.
2. Decide what content is stored, what is masked, who has access and when it is deleted. Masking happens in the app, before export.
3. Review every known failure and complaint, plus a random sample. Report the two groups separately, because the first one is biased towards failures.
4. Label PASS or FAIL with a note and the rubric version, before seeing any judge verdict.
5. Export labels. Turn useful failures into cases in `evals/` after private data is removed and the owner approves each one. They then stay as regression cases.

**Limits**

- Exports can be lost during outages or restarts. Trace counts are compared with an independent source such as a usage table, and a gap is `UNPROVEN`.
- A tracing outage must never break the product.
- **Tutor is an exception until the owner decides otherwise.** Its own plan keeps prompts, photos and audio inside Tutor, sends only metadata to telemetry, and proposed a Langfuse pilot. Labelling full conversations in Phoenix would change that rule.

### Judges

1. **Draft** needs 20 human passes and 20 human failures for that failure mode (`write-judge-prompt.md`).
2. **Trust** needs about 50 of each, split into train, dev and test. TPR and TNR should both exceed 90%, with 80% as the minimum (`validate-evaluator.md`). Until then its verdicts are advisory and cannot make a report green.
3. `judge-prompt.md` is filled from the rubric: role, app description, one failure mode, PASS and FAIL, examples of both, then reasoning before the verdict. A script check allows examples from the train split only.
4. Every score stores the judge model, prompt version and rubric version.
5. A judge never overrules a failed code check.

### Where the course notes go

| Notes | Reference | Enforced by a script or template |
|---|---|---|
| Why evals are hard | `choosing-evals.md` | Many good answers: rules and valid alternatives, not one string. Silent failure: start/end events. Unrepeatable output: recordings, and a declared trial count for live runs |
| What to evaluate, hard ceilings, rigor | `choosing-evals.md` | Plan must cover domain, generation, instructions, cost and latency, or mark one not applicable. `run.mjs` stops at a ceiling |
| Four kinds of evaluation, five worked examples | `choosing-evals.md` | Plan names one evaluator per failure mode, code first |
| Error analysis, open and axial coding, about 100 traces | `error-analysis-and-rubrics.md` | Note first, category second. The five categories are starting points. The plan reports how many traces were read and any shortfall |
| Rubric entry, testing, disagreements, versions | `error-analysis-and-rubrics.md` | Rubric template and checks, raw agreement and Cohen's kappa |
| Component checks, end state before path, trajectory | `agents-and-traces.md` | Separate outcome and component results. A forbidden action fails even when the outcome is right |
| Judge types, prompt, alignment, bias, cost | `judges.md` | Judge gates and template. TPR, TNR, and precision and recall on FAIL |
| Production logs, agent metrics | `agents-and-traces.md` | Trace format. Success, efficiency and redundancy, undefined when the shortest path is unknown |
| Conversations: whole first, three cross-turn risks, three test types | `agents-and-traces.md` | Cases are labelled single-turn, N-1 replay or simulated user. Simulated users need a turn cap and a budget |
| How multi-agent systems fail | `agents-and-traces.md` | Checklist only |

Points to settle when writing the guide:

- **Recall on FAIL and TNR are the same number** when PASS is the positive label. Reports show it once, with both names.
- **Judge alignment jumps from step 3 to step 5** in the notes. The guide fills the gap with: change one thing, rerun dev, then freeze the judge before the single test run.
- **Agreement on 10 to 20 traces is a rough signal.** Reports show counts beside kappa, and "undefined" when chance agreement is 1.
- **The 44%, 32% and 24% multi-agent figures** need a source before they are quoted. They are not expected rates for another project.
- **Step accuracy** covers observable decisions only, because hidden reasoning is not recorded.

## Tasks

Four pull requests. Each merge needs the owner's go-ahead.

### PR 1 · Remove the old attempt

**Task 1.** Save the uncommitted round-37 edits as a patch in `~/Work/agent/`, then remove the old code.
- Restore `scripts/trust-loop/routing.mjs` to `c26d585` (the merge before eval work began). Delete `plan-reassess.mjs`, which was added by that work.
- Delete `scripts/trust-loop/eval-*.mjs`, `scripts/eval/`, `tests/trust-loop/eval-routing*.test.mjs`, `tests/repo/eval-*.test.mjs` and the old `skills/eval/` content.
- Remove the `scripts/eval/**` adapter path and the `eval` catalog row.
- **Done when:** no eval code remains under `scripts/`, `routing.mjs` matches `c26d585`, and `make test unit static integration` passes.
- **Known effect:** the router again labels eval requests as `feature` when something runs it. No Claude, Codex or Gemini settings file was found to reference it.

### PR 2 · Readable skill

**Task 2.** Copy upstream files, license and manifest. Move still-useful facts from `docs/eval-upstream-pin.md` into the manifest or `SKILL.md`, then delete that file.
- **Done when:** a test matches every copy to its recorded hash, and every sibling name and relative link resolves locally.

**Task 3.** Write `SKILL.md`, `contracts.md` and the four guide files, and make the skill visible.
- **Done when:** `SKILL.md` is under 200 lines, its description is at most 400 characters and covers eval, evaluate and 评测, the catalog stays within its 13,500 budget (Claude has 903 characters left), and every row in "Where the course notes go" has a home in the guide.
- Adding the `~/.claude/skills/eval` link changes the home folder, so do it after merge.

### PR 3 · Plan, rubric and suite

**Task 4.** `inspect.mjs` and `check-plan.mjs`, tests first.
- **Done when:** each rejection rule, including rubric rules, has a failing plan and a passing neighbour, and a file snapshot shows neither script writes to the project.

**Task 5.** `scaffold.mjs`, rubric template, `run.mjs` and `report.mjs`.
- **Done when:** a changed plan, an existing file and a linked path are each refused, a fake live call is blocked at zero budget and at each ceiling, and the generated suite runs with `~/.agents` unavailable.

**Task 6.** `check-suite.mjs`.
- **Done when:** it rejects an evaluator that always passes, one that always fails, and every tampered result listed above.

### PR 4 · Traces, platform, metrics and judge template

**Task 7.** `trace.mjs` and the trace completeness check.
- **Done when:** a crash, a timeout, an unreadable reply, a missing parent and a dropped trace are each visible, parallel calls keep the right parent, and a planted secret never reaches the file.

**Task 8.** OpenTelemetry setup template, `import-traces.mjs` and a short Phoenix guide in `agents-and-traces.md`.
- **Done when:** the same run recorded locally and through a recorded Phoenix export gives the same verdict, a missing span is `UNPROVEN`, labels keep their rubric version, masked fields never leave the app, and the app still works when Phoenix is down.
- Tests use recorded exports. One real round trip with synthetic data against a local Phoenix container needs the owner's go-ahead to install it.

**Task 9.** `metrics.mjs` and the judge prompt template.
- **Done when:** results match hand-computed examples, zero denominators are undefined, a judge that always says PASS is not trusted, and a dev or test example in the prompt is rejected.

**Task 10.** End-to-end test on two disposable projects with different domains, reusing the old customer/orders join as one fixture.
- **Done when:** each suite catches its known defect, accepts a valid alternative, and leaves product files unchanged.

## Stage policy

| Stage | Decision | Evidence |
|---|---|---|
| quick | optional | Focused tests for the changed script |
| full | required | `make test unit static integration`, then `make gate` on a clean commit |
| deep | required for PRs 3 and 4 | Tampered plans and results, linked paths, incomplete traces, secret redaction |
| replay | excluded | No external integration |
| live | pending-authority | Fresh Claude and Codex sessions to prove the skill triggers |
| hosted | pending-authority | Pull request checks |
| release | pending-authority | Merge to `main` |

## Old phases

| Phase | Now |
|---|---|
| 2A, 2B | Replaced by Tasks 1 to 10. The upstream review and pin are reused |
| 2C | Missing, stale, duplicate and empty results, and denied spend, move to Tasks 5 and 6. Judge metrics move to Task 9. Paired comparisons and pass@k wait for a project that needs them |
| 3A, 2E | Remain the real acceptance tests, on Tutor and on an unrelated project. Separate approval |
| 2D, 3B | Unchanged and out of scope |

## Assumptions to validate

On 22 December 2026 each client saw five prompts in fresh sessions. Each prompt ran once per client. This sample cannot establish a routing rate. No session wrote a file.

- [ ] Both clients chose `eval` for `eval`, `eval the SQL generator` and `eval worksheet generation`. For `eval AGENTS.md, CLAUDE.md and GEMINI.md`, Claude chose `context-engineering` and Codex chose `eval`. Neither chose the skill for `Explain JavaScript eval()`.
- [x] Neither client listed the upstream reference files as skills.
- [ ] Agents follow the local file map. No session got far enough to need an upstream file.
- [x] The Phoenix labelling loop from Node worked with and without authentication.
- [ ] Task 10 is the only evidence for non-SQL work. Tutor remains open.

## Not doing

- **Prompt-wording classifier:** 36 review rounds did not make it reliable, and a visible skill serves the same need.
- **Shared eval runner or dashboard:** each project owns its suite.
- **Python templates in the first version:** Node first, by owner decision. Python projects can use the workflow, plan check and formats, but would write their own runner and report.
- **Fleiss' and weighted kappa in the first version:** labels are binary and most projects start with one or two reviewers. With three or more, `metrics.mjs` says it is unsupported instead of using the wrong formula.
- **Our own trace viewer or monitoring:** Phoenix covers this. `error-discovery.md` covers a one-off review page for projects without a platform.
- **A vendor-hosted trace platform by default:** self-hosted unless the owner chooses otherwise for that project.
- **Automatic judges, synthetic data or installs:** each needs the owner's approval.
