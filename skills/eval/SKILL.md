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

No helper scripts exist yet. Do every step, including the checks, by hand.

### 1. Inspect (read-only)

Find the capability, who relies on it, the language, the test runner, existing eval commands, recordings or traces, and the Git revision.

### 2. Find failures

Read real outputs and ask the owner for examples. Note first, group second. Mark each failure `observed`, `owner-stated` or `suspected`, with its evidence.
Read [error-analysis-and-rubrics.md](references/guide/error-analysis-and-rubrics.md).

### 3. Plan

Show the whole plan in the chat, in the `plan.json` format from [contracts.md](references/contracts.md), with a short readable summary. Read [choosing-evals.md](references/guide/choosing-evals.md).

Check it yourself before showing it. Do not show a plan that fails any line:

- The capability, the decision it informs and the exclusions are named.
- Domain, generation, instructions, cost and latency are covered or marked not applicable.
- Every failure mode has an origin, a binary PASS and FAIL rule, and a rubric complete enough for its evaluator.
- Every failure mode has a control that must fail and a valid neighbour that must pass.
- Cases cover the final outcome, and the component where the failure starts when it can be observed.
- IDs are unique and every reference resolves.
- Money has a currency, such as USD or CNY.
- Each evaluator is `code`, `human` or `judge`. Prefer code. A judge says why code cannot decide and states how many human labels exist.
- Ceilings for spend, calls, retries and time per request are stated. The live budget defaults to zero.
- The number of traces read, and any shortfall, is stated.
- The trace mode and any product files to change are stated.

### 4. Approve

Ask the owner for an explicit yes. Silence or "looks fine so far" is not a yes. The yes covers that exact plan. If any value in it changes, ask again. Reformatting is not a change.

### 5. Build

Create only new files under `evals/` (or the project's own eval folder, adding only what is missing). Never overwrite a file or follow a link out of the project.

| Files | Content |
|---|---|
| `plan.json`, `cases.jsonl`, `rubrics/`, `controls/` | The approved suite |
| `evaluators/`, `run.mjs`, `report.mjs` | `run.mjs` calls the real capability, enforces ceilings and writes one result per expected result |
| `trace.mjs`, `metrics.mjs`, `import-traces.mjs` | Tracing; agreement and judge numbers if labels are compared; import only with a platform |
| `recordings/`, `labels.jsonl`, `judges/` | Committed evidence. Sanitized content the owner approved |
| `traces/`, `results/` | Local output, ignored by Git |

The formats are in [contracts.md](references/contracts.md). The suite must run without `~/.agents`. In a Python project, write the runner and report in Python with the same formats.

### 6. Prove the suite can fail

- Each evaluator rejects its known-bad control and accepts its valid one.
- The report is not green when a result is removed, duplicated, skipped or unknown, or when there are no cases.
- Every rubric is complete. Labels under an older rubric version are reported as stale.
- Traces used as evidence are complete.

### 7. Report

Counts and verdict come from the suite's own report command, not from your reading. `PASS`, `FAIL` or `UNPROVEN`. Missing evidence is always `UNPROVEN`. Then explain the result and propose the next experiment.

## Judge gates

Use a judge only when code cannot decide. Read [judges.md](references/guide/judges.md) first.

1. A judge may be planned with no labels. Build no judge prompt until there are 20 human passes and 20 human failures for that failure mode. Until then its results are `UNPROVEN`.
2. Trust needs 50 human passes and 50 human failures across train, dev and test, with TPR and TNR on test of at least 80%. Aim above 90%. The report computes this from the labels and the judge verdicts, never from a claim in a result. Until then its verdicts are advisory and cannot make a report green.
3. Prompt examples come from the train split only.
4. Store judge model, prompt version and rubric version with every score.
5. A judge never overrules a failed code check.

## Trace platform

The plan states which mode is used. No platform is required.

| Case | Choice |
|---|---|
| Small project, offline tests | A local JSONL file in the format in [contracts.md](references/contracts.md) |
| Monitoring wanted | OpenTelemetry to a self-hosted Phoenix |
| The project already has Langfuse, Phoenix, OpenTelemetry or a usage table | Reuse it |

Langfuse is the alternative when review queues matter more. Never use a vendor-hosted platform by default. Instrumenting product code needs its own approval.

Before real data reaches Phoenix, from its docs as read on 22 December 2026 and not yet tried here: turn on authentication (off by default), set `PHOENIX_SECRET`, change the default admin password, create API keys, set `PHOENIX_TELEMETRY_ENABLED=false`, and prove masking with a planted test value. Use separate dev and prod projects. A tracing outage must never break the product.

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
