---
name: eval
description: "Plan and build evals for an LLM, RAG or agent feature in any project, run existing evals, or check whether they can be trusted. Use for eval, evals, evaluate, evaluation, LLM judge, error analysis, 评测, 评估. Not for JavaScript eval()."
---

# Eval

Help the owner build evals they can trust, in whatever project they are working in.

This file is the only entry point. The files under `references/` are read when a step needs them. Where one of them disagrees with this file, SKILL.md wins.

## Approval rule

- Write nothing to the target project before an explicit yes to the plan. That includes notes, traces and review pages.
- A yes to the plan is not a yes to spend. Paid model calls need separate approval.
- Ask separately before installing anything, changing product code, generating synthetic data, adding a judge or sending data outside the machine.
- Reading files is fine. Running the target project's code is not part of inspection.

## Which situation is this?

| The owner wants | Do |
|---|---|
| Evals, and the project has none | The seven steps below |
| Existing evals run | Find the project's own eval or test command and run it. Say first if it can cost money. Report its result. No planning, no building |
| To know "Can I trust these evals?" | Inspect, then follow [eval-audit.md](references/upstream/eval-audit.md). Read-only: report findings, change nothing |
| Something unclear | Ask one question. Never start building a feature instead |

## The seven steps

The scripts are offline, use only Node, and print JSON. Exit 0 is pass, 1 is fail, 2 is bad input or missing evidence. `DIR` is the target project.

### 1. Inspect (read-only)

```sh
node ~/.agents/skills/eval/scripts/inspect.mjs --project DIR
```

It reports languages, test runner, eval and test commands, possible recordings and the Git revision. Then read the code yourself to find the capability and who relies on it.

### 2. Find failures

Read real outputs and ask the owner for examples. Note first, group second. Mark each failure `observed`, `owner-stated` or `suspected`, with its evidence.
Read [error-analysis-and-rubrics.md](references/guide/error-analysis-and-rubrics.md).

### 3. Plan

Write the plan in the `plan.json` format from [contracts.md](references/contracts.md). Read [choosing-evals.md](references/guide/choosing-evals.md). Check it from standard input, so nothing is written to the project:

```sh
node ~/.agents/skills/eval/scripts/check-plan.mjs <<'PLAN'
{ ...the whole plan... }
PLAN
```

Fix every listed problem. Then show the owner the whole plan, its summary, blocked judges and digest in the chat. Do not show a plan that fails.

`tracing.record` lists the only fields that get saved, committed and, with Phoenix, sent. Name every field a case input has and every field an evaluator or labeler reads, and no secret. Say the list to the owner.

The script cannot judge these, so check them yourself: the failures are the ones that matter, each PASS and FAIL rule is observable, the valid neighbour really is valid, and the live budget is zero unless the owner set another.

### 4. Approve

Ask the owner for an explicit yes. Silence or "looks fine so far" is not a yes. The yes covers that exact plan and its digest. If any value in it changes, ask again. Reformatting is not a change.

To change the plan of a built suite: run `check-plan.mjs` on the new plan, get a new explicit yes, then update both `evals/plan.json` and the digest in `evals/approved.json`, with the cases, controls and rubrics the change touches. Edit those files directly, because `scaffold.mjs` never overwrites. See Approved plan in [contracts.md](references/contracts.md). Never write `approved.json` for a plan the owner has not approved.

### 5. Build

Pass the same plan and the approved digest:

```sh
node ~/.agents/skills/eval/scripts/scaffold.mjs --project DIR --digest SHA <<'PLAN'
{ ...the approved plan... }
PLAN
```

It creates new files only and refuses overwrites and links. If the project already has its own eval folder or format, follow that instead and add only what is missing.

| Files | Content |
|---|---|
| `plan.json`, `cases.jsonl`, `rubrics/`, `controls/` | The approved suite. Editing what the plan fixed stops `PASS` |
| `approved.json` | The approved digest. Live runs refuse without a match |
| `evaluators/` | One stub per failure mode. A stub returns `UNPROVEN`. Write each check from its rubric |
| `adapter.mjs` | Fill in to call the real capability. Every paid request goes through `call` |
| `run.mjs`, `report.mjs`, `lib/` | Runner with ceilings and the report. Do not weaken them to get a pass |
| `trace.mjs` | Records what happened, only the fields in `tracing.record`. The adapter and an instrumented app both use it |
| `metrics.mjs` | Agreement and judge quality, with counts |
| `phoenix.mjs`, `import-traces.mjs` | Only for a Phoenix plan |
| `recordings/`, `labels.jsonl`, `judges/` | Committed evidence. Sanitized content the owner approved. You add these |
| `traces/`, `results/` | Local output, ignored by Git |

The formats are in [contracts.md](references/contracts.md). Recordings are written in its trace format. The suite must run without `~/.agents`. In a Python project, write the runner and report in Python with the same formats.

To record: with approved spend, `node evals/run.mjs --live` writes `evals/traces/<run>.jsonl`. After the owner has read it, copy it to `evals/recordings/`. A recording of a failed run, with a cut output, or lacking part of its case's input cannot give `PASS`.

Reading `trace` includes destructuring it, spreading the arguments or serializing them. In live runs and replay, if any span has `dropped` above zero or a nonempty `truncated` list, the runner changes a trace reader's `PASS` to `UNPROVEN`. The reason names the affected spans. It leaves other verdicts and evaluators that ignore `trace` alone.

If the missing data cannot affect the check, the evaluator may export `const incompleteTraceReason = 'The password is private and the check uses only the table name'`. Only a nonblank string counts. The runner includes it in the result reason when keeping the pass. Never record a secret to satisfy a check.

### 6. Prove the suite can fail

```sh
node ~/.agents/skills/eval/scripts/check-suite.mjs --project DIR
```

This runs the project's evaluators and report, so run it only after the plan is approved. Fix every failed check. `human` and `judge` evaluators are not run offline, so a suite that has them stays `UNPROVEN` here.

### 7. Report

From the project root:

```sh
node evals/run.mjs            # replay recordings, no calls
node evals/run.mjs --live     # real capability, only with approved spend
node evals/report.mjs         # counts and verdict
```

Say which mode the report graded. A replay grades recorded outputs, not the current code, so never present a replay `PASS` as proof that a change works.

Counts and verdict come from the report command, not from your reading. `PASS`, `FAIL` or `UNPROVEN`. Missing evidence is always `UNPROVEN`. Then explain the result and propose the next experiment.

## Judge gates

Use a judge only when code cannot decide. Read [judges.md](references/guide/judges.md) first.

1. A judge may be planned with no labels. Build no judge prompt until there are 20 human passes and 20 human failures for that failure mode. Until then its results are `UNPROVEN`.
2. Trust needs 50 human passes and 50 human failures across train, dev and test, with TPR and TNR on test of at least 80%. Aim above 90%. The report computes this from the labels and the judge verdicts, never from a claim in a result. Until then its verdicts are advisory and cannot make a report green.
3. Prompt examples come from the train split only. Build the prompt with the script, which refuses a blocked judge and held-out examples:
   ```sh
   node ~/.agents/skills/eval/scripts/judge-prompt.mjs --project DIR --failure-mode ID [--trace TRACE_ID]
   ```
4. Store judge model, prompt version and rubric version with every score.
5. A judge never overrules a failed code check.

`node evals/metrics.mjs` shows TPR, TNR (recall on FAIL), precision on FAIL and agreement between labelers, with counts.

## Trace platform

The plan states which mode is used. No platform is required.

| Case | Choice |
|---|---|
| Small project, offline tests | A local JSONL file in the format in [contracts.md](references/contracts.md) |
| Monitoring wanted | OpenTelemetry to a self-hosted Phoenix |
| The project already has Langfuse, Phoenix, OpenTelemetry or a usage table | Reuse it |

Langfuse is the alternative when review queues matter more. Never use a vendor-hosted platform by default. Instrumenting product code needs its own approval.

Before sending real data to Phoenix, turn on authentication (off by default), set `PHOENIX_SECRET`, change the default admin password, create API keys, set `PHOENIX_TELEMETRY_ENABLED=false` and prove masking with a planted test value. Use separate dev and prod projects. A tracing outage must never break the product.

`evals/phoenix.mjs` sends masked events from `evals/trace.mjs`. `evals/import-traces.mjs` converts an export into recordings and labels. Phoenix stores annotation times to whole seconds. The importer rejects an older export without changing labels. If the newest annotation has the same time but a different label, note, split or rubric version, the importer rejects it and appends one withdrawal. Repeating that export still exits 1 and adds nothing. The human result is `UNPROVEN`. The trace is excluded from agreement, judge counts, trust, metrics and prompt examples for that failure mode, even if another person labelled it. Ask the same person to label it again in Phoenix at a later time and import again. A dev or test trace stays held out of prompts.

On 22 December 2026 the reviewer tried local Phoenix 23.2.0 with and without authentication using made-up data and `@arizeai/phoenix-otel` 3.1.1. Installing it requires approval. With authentication on, requests without a key got 401. Sending with a missing or wrong key showed one failure at shutdown and left the app running normally. API keys worked for sending, export and REST labels. Phoenix filled `user_id`, so `--labeler` was unnecessary. With `PHOENIX_TELEMETRY_ENABLED=false` the page loaded neither Scarf nor Reo.dev. Outages were simulated with a local fake collector. Still untested are hand labelling in the web page, outages of a real server and other Phoenix versions.

Trace details: [agents-and-traces.md](references/guide/agents-and-traces.md).

## Upstream skill map

The upstream files name each other as skills to load. None of them is installed. Read the local file instead.

| Name | File | Read it when |
|---|---|---|
| `error-discovery` | [error-discovery.md](references/upstream/error-discovery.md) | Traces exist and the failures are unknown |
| `eval-audit` | [eval-audit.md](references/upstream/eval-audit.md) | Asked whether existing evals can be trusted |
| `write-code-eval` | [write-code-eval.md](references/upstream/write-code-eval.md) | Code can decide the rule |
| `write-judge-prompt` | [write-judge-prompt.md](references/upstream/write-judge-prompt.md) | The rule needs interpretation |
| `validate-evaluator` | [validate-evaluator.md](references/upstream/validate-evaluator.md) | Checking a judge against human labels |
| `evaluate-rag` | [evaluate-rag.md](references/upstream/evaluate-rag.md) | The capability retrieves documents |
| `generate-synthetic-data` | [generate-synthetic-data.md](references/upstream/generate-synthetic-data.md) | There are too few real inputs |
| `build-review-interface` | [build-review-interface.md](references/upstream/build-review-interface.md) | People need a labeling screen |
| `evals-start` | [SKILL.md](SKILL.md) | Never. It was only a routing table, and this file does that job |

[review-loop.md](references/upstream/review-loop.md) is the second half of `error-discovery`.

## Where upstream needs care

These files are copied unchanged from [ai-evals-course/evals-skills](https://github.com/ai-evals-course/evals-skills) (Apache-2.0, Shreya Shankar and Hamel Husain). The pin and hashes are in [manifest.json](references/upstream/manifest.json).

- **Writes and servers:** `error-discovery` writes `error_discovery_data/`, runs a local Python web server and may load scripts from a CDN. Approval rule first.
- **Interactive only:** never claim a review loop ran in a non-interactive session.
- **Model calls:** synthetic data, judges, judge validation and RAG evaluation can call a model. That is spend.
- **Outside systems:** `eval-audit` may read an observability MCP server. Read only.
- **Installs:** `sklearn`, `numpy` and `judgy` are optional and not installed. Ask first.
- **Verdict words:** upstream `Pass` and `Fail` mean `PASS` and `FAIL` here.
- **Project runners:** upstream teaches methods only. Always prefer the project's own command.
