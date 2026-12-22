# Contracts

Exact formats for the files an eval suite reads and writes. The examples describe one suite for a SQL generator.

Files live in the target project under `evals/`. If the project already has an eval format, follow it and keep the same meanings.

| Path | In Git | Content |
|---|---|---|
| `plan.json`, `cases.jsonl`, `rubrics/`, `controls/` | yes | The approved suite |
| `approved.json` | yes | The digest the owner approved. See Approved plan |
| `recordings/`, `labels.jsonl`, `judges/` | yes | Evidence. Only sanitized content the owner approved |
| `labelled/` | yes | `evals/labelled/` holds imported production traces with no case. They back labels and judge examples. The report does not read them |
| `traces/`, `results/` | no | Local output of runs |

## Common rules

| Rule | Value |
|---|---|
| Encoding | UTF-8. JSONL means one JSON object per line, no blank lines |
| ID | String matching `^[a-z0-9][a-z0-9-]*$`, unique within its kind |
| Time | ISO 8601 in UTC, for example `2026-12-22T09:00:00Z` |
| Unknown field | Rejected. Only the free-form objects below may hold any keys |
| Unknown number | `null`. Never write `0` for "not measured" |
| Money | `{"amount": number, "currency": "USD"}`. `amount` 0 or more. `currency` is a three-letter uppercase ISO 4217 code. Amounts are never converted |
| "text" type | Non-empty string |
| Required column | `yes`, `no`, or the condition that makes it required |

## Exit codes

| Code | Plan check | Suite check and report |
|---|---|---|
| 0 | Plan is valid | `PASS` |
| 1 | Plan breaks a rule | `FAIL` |
| 2 | Input cannot be read, is not JSON, has an unknown `schema`, or is nested more than 64 levels | `UNPROVEN`, or bad input |

`scaffold.mjs` exits 0 when it created the suite, 1 when it refused (broken rule, other digest, existing or linked path, failed write) and 2 on bad input. `run.mjs` exits 0 when it wrote every expected result and 2 when it stopped early or could not read an input. Its exit code is not the verdict.

## plan.json

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `schema` | string | yes | `eval-plan-v1` |
| `capability` | object | yes | `id` ID, `name` text, `description` text, `entry` text (file and function, or command) |
| `decision` | text | yes | The decision the result informs |
| `exclusions` | text array | yes | At least one item |
| `coverage` | object | yes | Exactly these keys: `domain`, `generation`, `instructions`, `cost`, `latency` |
| `coverage.*` | object | yes | `status`: `covered` or `not-applicable`. `note` text |
| `rigor` | object | yes | `level`: `low`, `medium` or `high`. `reason` text |
| `tracing` | object | yes | See below |
| `errorAnalysis` | object | yes | `tracesRead` integer, 0 or more. `shortfall` text, required when `tracesRead` is under 100 |
| `ceilings` | object | yes | See below |
| `trials` | integer | yes | 1 to 1000. Runs of each case |
| `failureModes` | array | yes | At least one |
| `cases` | array | yes | At least one. Fields under cases.jsonl |
| `controls` | array | yes | Fields under controls |

`tracing`

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `mode` | string | yes | `local` or `platform` |
| `platform` | string | when `mode` is `platform` | `phoenix`, `langfuse`, `opentelemetry`, `other` |
| `instrument` | text array | yes | Product files to change. Empty means none. Each needs separate approval |
| `record` | text array | yes | The only fields of inputs and outputs that are recorded, as dotted names. May be empty. See Recorded content |

`ceilings`. All four are hard limits and must be stated. The default live budget is zero.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `spend` | money | yes | Per run. An `amount` of 0 means no paid calls |
| `calls` | integer | yes | 0 or more live model calls per run |
| `retries` | integer | yes | 0 or more, per call |
| `requestTimeoutMs` | integer | yes | 1 or more |

`failureModes[]`

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `id` | ID | yes | |
| `name` | text | yes | Observable, for example "Wrong join" |
| `category` | string | yes | `judgment`, `groundedness`, `execution`, `completion`, `propagation`, `other` |
| `component` | text or null | yes | Where the failure starts. `null` if it cannot be observed |
| `origin` | string | yes | `observed`, `owner-stated`, `suspected` |
| `evidence` | text | yes | Where it came from: trace IDs, the owner's words, or why it is suspected |
| `evaluator` | object | yes | `type`: `code`, `human` or `judge`. `check` text: what it does |
| `evaluator.reason` | text | when `type` is `judge` | Why code cannot decide |
| `evaluator.humanLabels` | object | when `type` is `judge` | `pass` and `fail` integers, each 0 or more. Human labels held when the plan was written |
| `rubric` | object | yes | See below |

`failureModes[].rubric`

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `owner` | text | yes | Use `unassigned` only for `code` |
| `definition` | text | yes | One yes/no observable |
| `pass` | text | yes | |
| `fail` | text | yes | |
| `edgeCases` | text array | yes | `human` and `judge`: at least one |
| `ignore` | text array | yes | `human` and `judge`: at least one |
| `examples` | array | yes | `label` `PASS` or `FAIL`, `borderline` boolean, `output` text, `why` text. `code`: one or more per label. `human` and `judge`: two or more per label, one of them borderline |

Cross-reference rules

A judge with fewer than 20 `PASS` or 20 `FAIL` labels leaves the plan valid but is **blocked**. See Judge verdicts.

- Every `failureModes` ID used by a case or control exists.
- Each failure mode has an `outcome` case. When its `component` is not null it also has a `component` case whose `component` matches.
- Each failure mode has a `FAIL` control and a `PASS` control on the same case.

```json plan
{
  "schema": "eval-plan-v1",
  "capability": {"id": "sql-generator", "name": "SQL generator", "description": "Turns a sales question into one SQL query", "entry": "src/sql/generate.mjs#generateSql"},
  "decision": "Whether a prompt change is safe to ship",
  "exclusions": ["Wording of the chat reply"],
  "coverage": {
    "domain": {"status": "covered", "note": "Customer and order questions"},
    "generation": {"status": "covered", "note": "Query result rows"},
    "instructions": {"status": "not-applicable", "note": "No formatting rules"},
    "cost": {"status": "covered", "note": "Spend and call ceilings"},
    "latency": {"status": "covered", "note": "Request timeout"}
  },
  "rigor": {"level": "medium", "reason": "Internal reports, wrong numbers cause rework"},
  "tracing": {"mode": "local", "instrument": [], "record": ["question", "schema", "sql", "note", "raw"]},
  "errorAnalysis": {"tracesRead": 30, "shortfall": "Only 30 recorded questions exist"},
  "ceilings": {"spend": {"amount": 0, "currency": "USD"}, "calls": 0, "retries": 0, "requestTimeoutMs": 30000},
  "trials": 1,
  "failureModes": [
    {
      "id": "wrong-join",
      "name": "Wrong join",
      "category": "execution",
      "component": "write-sql",
      "origin": "observed",
      "evidence": "Recorded traces t0 and t7 counted orders twice",
      "evaluator": {"type": "code", "check": "Run the query on fixture data and compare rows"},
      "rubric": {
        "owner": "unassigned",
        "definition": "The query returns the reference rows on the fixture data",
        "pass": "Returned rows equal the reference rows",
        "fail": "A row is missing, extra or has a different value",
        "edgeCases": ["Row order matters only when the question asks for a ranking"],
        "ignore": ["SQL style and column aliases"],
        "examples": [
          {"label": "PASS", "borderline": false, "output": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id", "why": "Joins on the foreign key"},
          {"label": "FAIL", "borderline": false, "output": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id", "why": "Joins on the wrong column"}
        ]
      }
    },
    {
      "id": "note-contradicts-sql",
      "name": "Note contradicts the query",
      "category": "groundedness",
      "component": null,
      "origin": "owner-stated",
      "evidence": "Owner: the note said refunds were excluded, but the query counted them",
      "evaluator": {"type": "judge", "check": "Compare the explanatory note with the query", "reason": "The note is free text and can say the same thing many ways", "humanLabels": {"pass": 24, "fail": 21}},
      "rubric": {
        "owner": "owner",
        "definition": "Every statement in the note is true of the query",
        "pass": "The note claims only what the query does",
        "fail": "The note claims a filter, grouping or order the query does not have",
        "edgeCases": ["An empty note is PASS"],
        "ignore": ["Tone and length of the note"],
        "examples": [
          {"label": "PASS", "borderline": false, "output": "Totals per customer. (query groups by customer)", "why": "The grouping is there"},
          {"label": "PASS", "borderline": true, "output": "All orders are counted. (query has no filter)", "why": "Vague but true"},
          {"label": "FAIL", "borderline": false, "output": "Refunds are excluded. (query has no filter)", "why": "Claims a filter that is missing"},
          {"label": "FAIL", "borderline": true, "output": "Top customers first. (query has no ORDER BY)", "why": "Implies an order the query does not set"}
        ]
      }
    }
  ],
  "cases": [
    {"id": "revenue-by-customer", "failureModes": ["wrong-join", "note-contradicts-sql"], "level": "outcome", "type": "single-turn", "source": "real", "input": {"question": "Revenue per customer"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}},
    {"id": "revenue-sql-step", "failureModes": ["wrong-join"], "level": "component", "component": "write-sql", "type": "single-turn", "source": "owner", "input": {"question": "Revenue per customer", "schema": "customers(id, name); orders(id, customer_id, total)"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}}
  ],
  "controls": [
    {"id": "join-on-order-id", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "FAIL", "output": {"sql": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id"}},
    {"id": "join-by-subquery", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "PASS", "output": {"sql": "SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers"}},
    {"id": "note-claims-filter", "failureMode": "note-contradicts-sql", "case": "revenue-by-customer", "expect": "FAIL", "output": {"sql": "SELECT customer_id, SUM(total) FROM orders GROUP BY customer_id", "note": "Refunded orders are excluded"}},
    {"id": "note-states-grouping", "failureMode": "note-contradicts-sql", "case": "revenue-by-customer", "expect": "PASS", "output": {"sql": "SELECT customer_id, SUM(total) FROM orders GROUP BY customer_id", "note": "One total per customer"}}
  ]
}
```

## Plan digest

The digest is the SHA-256, in lowercase hex, of the plan written as canonical JSON:

1. Parse the plan. If a key repeats, the last one counts, as in `JSON.parse`.
2. Sort the keys of every object, at every depth, by UTF-16 code unit order (the default JavaScript `sort`).
3. Keep array order.
4. Put no whitespace between tokens. Add no trailing newline.
5. Write strings, numbers, booleans and `null` as `JSON.stringify` writes them.
6. Hash the UTF-8 bytes.

Build the text directly. Rebuilding an object with sorted keys is not enough, because JavaScript moves number-like keys first.

Reformatting or reordering keys keeps the digest. Any change of value or array order makes a new one and needs a new approval. A digest shows the plan did not change in meaning. It does not show that a person approved it.

`scaffold.mjs --project DIR --digest SHA` creates the suite only for the plan with that digest.

Digest of the example plan: `579bb6a384698fa26688f958e9d3760c7dff7dbe2392d76d470a002ae21db748`

## Approved plan

`scaffold.mjs` writes `evals/approved.json`: `schema` (`eval-approved-v1`), `digest` (of the approved plan) and `date`.

The approved plan stays the authority after the suite is built.

| What | Rule | If broken |
|---|---|---|
| `plan.json` | Its digest equals the one in `approved.json` | `plan-drift`. `run.mjs --live` refuses with exit 2 before it loads the adapter or makes a call, also when `approved.json` is missing. `import-traces.mjs` refuses with exit 2 before it writes anything |
| Cases | Every plan case is in `cases.jsonl` with the same canonical JSON. Added cases are fine, for example regression cases | `case-drift`, naming the case |
| Controls | Every plan control is in `controls/` with the same canonical JSON. Added controls are fine | The suite check fails. The report does not read controls |
| Rubrics | Up to version `0.1` the Definition, PASS, FAIL, Edge cases and Ignore text and the Examples table rows are the plan's, ignoring runs of whitespace | `rubric-drift`. To change a rule, raise the version and add a changelog row |

Replay may run on a changed suite, but cannot give `PASS`.

**Changing the plan.** Check the new plan with `check-plan.mjs`, show it and its digest to the owner, and get a new explicit yes. Then edit `plan.json` to that plan, bring `cases.jsonl`, `controls/` and `rubrics/` in line, add files for new failure modes, and put the new digest and date in `approved.json`. `scaffold.mjs` never overwrites, so these edits are made by hand. A mistake shows as drift.

This makes a silent edit visible. It does not stop someone who edits both `plan.json` and `approved.json`: review changes to `approved.json` in Git.

## cases.jsonl

`evals/cases.jsonl`, one case per line, same objects as `plan.cases`.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `id` | ID | yes | |
| `failureModes` | ID array | yes | At least one, and must not repeat |
| `level` | string | yes | `outcome` or `component` |
| `component` | text | when `level` is `component` | |
| `type` | string | yes | `single-turn`, `n-1-replay`, `simulated-user` |
| `source` | string | yes | `real`, `owner`, `synthetic` |
| `input` | free-form object | yes | What the capability receives |
| `expected` | free-form object | no | Reference data for the evaluator |
| `history` | array | when `type` is `n-1-replay` | Objects with `role` and `content` text |
| `maxTurns` | integer | when `type` is `simulated-user` | 1 or more |

```jsonl cases
{"id": "revenue-by-customer", "failureModes": ["wrong-join", "note-contradicts-sql"], "level": "outcome", "type": "single-turn", "source": "real", "input": {"question": "Revenue per customer"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}}
{"id": "revenue-sql-step", "failureModes": ["wrong-join"], "level": "component", "component": "write-sql", "type": "single-turn", "source": "owner", "input": {"question": "Revenue per customer", "schema": "customers(id, name); orders(id, customer_id, total)"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}}
```

## Controls

`evals/controls/<failure-mode-id>.jsonl`. A control is a fixed output with a known answer. It tests the evaluator, not the capability.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `id` | ID | yes | |
| `failureMode` | ID | yes | |
| `case` | ID | yes | A case that lists this failure mode |
| `expect` | string | yes | `PASS` or `FAIL` |
| `output` | free-form object | yes | Same shape the capability returns |

```jsonl controls
{"id": "join-on-order-id", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "FAIL", "output": {"sql": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id"}}
{"id": "join-by-subquery", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "PASS", "output": {"sql": "SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers"}}
{"id": "note-claims-filter", "failureMode": "note-contradicts-sql", "case": "revenue-by-customer", "expect": "FAIL", "output": {"sql": "SELECT customer_id, SUM(total) FROM orders GROUP BY customer_id", "note": "Refunded orders are excluded"}}
{"id": "note-states-grouping", "failureMode": "note-contradicts-sql", "case": "revenue-by-customer", "expect": "PASS", "output": {"sql": "SELECT customer_id, SUM(total) FROM orders GROUP BY customer_id", "note": "One total per customer"}}
```

## Evaluator interface

`evals/evaluators/<failure-mode-id>.mjs` exports `evaluate({ testCase, output, trace })`. `testCase` is the case object. `trace` is the array of events, empty for a control. It returns `{ verdict, reason }`, where `verdict` is `PASS`, `FAIL` or `UNPROVEN` and `reason` is text. It returns `UNPROVEN` when it lacks what it needs. It must not call a paid service unless the ceilings allow it.

`run.mjs` also passes `call`, the guarded call wrapper, and every paid request goes through it. In replay and in the suite check `call` always refuses. A judge evaluator also returns `judge` (`model`, `promptVersion`, `reasoning` text) when it ran.

## Adapter and ceilings

`evals/adapter.mjs` exports `run({ testCase, call, trace })`, which returns the capability's output object, and `versions`. It is loaded only by `run.mjs --live`. `trace` is the recorder of `evals/trace.mjs`: `tool(name, input, work)`, `retrieval`, `guardrail`, `delivery`, `parse(name, raw, parser)` and `span({ kind, name, input }, work)`. A span's work receives `set({ output, usage, documents, endState })`. The output holds only what the user receives, never hidden reasoning.

`call` also takes `name` text and `input` object, both optional, for the record. Each attempt that passes the ceilings is a `model` span under the case's root span, with the raw reply in `output.raw` and `retryOf` on a retry. Requests made while grading are not spans of the case.

If an event cannot be recorded, the run stops after that case with `stopped: "recording-failed"`, so no further money is spent on evidence that cannot be kept. The run prints `recording: { failures, orphans }`.

`await call({ worstCost, send })` returns `value`. `worstCost` is the most the request can cost, as money in the ceiling's currency. `send({ signal })` makes the request and resolves to `{ value, usage: { inputTokens, outputTokens, cost } }`.

- Zero spend or zero calls blocks every live call, even a free one.
- Calls, and the worst-case cost, are reserved before each attempt. Every attempt counts as a call, and a failed one keeps its reservation.

| Ceiling | Limits | When reached |
|---|---|---|
| `spend`, `calls` | The run | A blocked call, or an actual cost above the spend ceiling, stops the run, even if the adapter catches the error. The case in progress gets no result |
| `retries`, `requestTimeoutMs` | One request | A failure or timeout after the last attempt ends that request, not the run. The case gets `UNPROVEN` results and its trace ends with `error` or `timeout`, even if the adapter catches the error. An evaluator whose request fails gives `UNPROVEN` |

## Rubric Markdown

`evals/rubrics/<failure-mode-id>.md`. The first version is `0.1`, written from the plan. After that this file is the source.

Fixed parts, in order:

1. Title `# Rubric: <failure-mode-id>`.
2. Four bullets: `Name`, `Version` (`MAJOR.MINOR`), `Owner`, `Evaluator` (`code`, `human`, `judge`).
3. Sections `Definition`, `PASS`, `FAIL`, `Edge cases`, `Examples`, `Ignore`, `Changelog`.
4. Examples table columns `Label`, `Borderline` (`yes` or `no`), `Output`, `Why`. Changelog columns `Version`, `Date` (`YYYY-MM-DD`), `Change`. In a cell write `\|` for a pipe and keep one line.

```markdown rubric
# Rubric: wrong-join

- Name: Wrong join
- Version: 0.1
- Owner: unassigned
- Evaluator: code

## Definition

The query returns the reference rows on the fixture data

## PASS

Returned rows equal the reference rows

## FAIL

A row is missing, extra or has a different value

## Edge cases

- Row order matters only when the question asks for a ranking

## Examples

| Label | Borderline | Output | Why |
|---|---|---|---|
| PASS | no | SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id | Joins on the foreign key |
| FAIL | no | SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id | Joins on the wrong column |

## Ignore

- SQL style and column aliases

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-12-22 | First version from the approved plan |
```

## Results

`evals/results/<run>.jsonl`, kept out of Git. One line for each case, failure mode listed by that case, and trial.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `run` | ID | yes | Same on every line of the file |
| `case` | ID | yes | |
| `failureMode` | ID | yes | |
| `trial` | integer | yes | 1 to `plan.trials` |
| `verdict` | string | yes | `PASS`, `FAIL`, `UNPROVEN` |
| `reason` | text | yes | |
| `evaluator` | string | yes | `code`, `human`, `judge`. Must equal the plan's type for this failure mode |
| `rubricVersion` | string | yes | Version of the rubric file used |
| `trace` | ID or null | yes | In `replay`, the recorded trace. In `live`, the run's trace. `null` only with `UNPROVEN` |
| `mode` | string | yes | `replay` (recorded replies) or `live` |
| `versions` | object | yes | `code`, `prompt`, `model`, `settings` text. Use `unknown` when unknown |
| `usage` | object | yes | `inputTokens`, `outputTokens`, `latencyMs`, each number or null. `cost` money or null |
| `judge` | object | when `evaluator` is `judge` and it ran | `model` text, `promptVersion` text, `reasoning` text. A result does not say whether the judge is trusted |
| `at` | time | yes | |

```jsonl results
{"run": "r1", "case": "revenue-by-customer", "failureMode": "wrong-join", "trial": 1, "verdict": "PASS", "reason": "Rows match", "evaluator": "code", "rubricVersion": "0.1", "trace": "rec-revenue-1", "mode": "replay", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}, "usage": {"inputTokens": 210, "outputTokens": 48, "cost": null, "latencyMs": 12}, "at": "2026-12-22T09:00:01Z"}
{"run": "r1", "case": "revenue-by-customer", "failureMode": "note-contradicts-sql", "trial": 1, "verdict": "PASS", "reason": "Note matches the query", "evaluator": "judge", "rubricVersion": "0.1", "trace": "rec-revenue-1", "mode": "replay", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}, "usage": {"inputTokens": 210, "outputTokens": 48, "cost": null, "latencyMs": 12}, "judge": {"model": "judge-model-2026-10-01", "promptVersion": "1", "reasoning": "The note names the grouping the query has"}, "at": "2026-12-22T09:00:01Z"}
{"run": "r1", "case": "revenue-sql-step", "failureMode": "wrong-join", "trial": 1, "verdict": "PASS", "reason": "Rows match", "evaluator": "code", "rubricVersion": "0.1", "trace": "rec-sql-step-1", "mode": "replay", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}, "usage": {"inputTokens": 230, "outputTokens": 48, "cost": null, "latencyMs": 11}, "at": "2026-12-22T09:00:02Z"}
```

This example run is `UNPROVEN`: the judge has too few labelled and judged traces to be trusted.

## Human results

1. The run writes `verdict` `UNPROVEN` with a reason such as `awaiting label`, and the trace ID.
2. The report ignores the verdict written for a `human` result. It uses the current labels for that trace and failure mode.
3. A label is current when it is the labeler's latest line for that trace and failure mode and has the rubric file's version.
4. If all current labels agree, that is the verdict. If there is none, or labelers disagree, it stays `UNPROVEN`.

## Judge verdicts

`evals/judges/<failure-mode-id>.jsonl`, one line for each labelled trace the judge has graded.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `trace` | ID | yes | A labelled trace |
| `split` | string | yes | `train`, `dev`, `test`. Must equal the split on the labels |
| `verdict` | string | yes | `PASS`, `FAIL` |
| `reasoning` | text | yes | |
| `model` | text | yes | |
| `promptVersion` | text | yes | |
| `rubricVersion` | string | yes | |
| `at` | time | yes | For the same trace, model, prompt version and rubric version, the latest wins |

```jsonl judges
{"trace": "rec-revenue-1", "split": "dev", "verdict": "PASS", "reasoning": "The note names the grouping the query has", "model": "judge-model-2026-10-01", "promptVersion": "1", "rubricVersion": "0.1", "at": "2026-12-22T11:00:00Z"}
```

### Trust

The report computes trust itself from these lines and `labels.jsonl`. It uses only lines with the same `model`, `promptVersion` and `rubricVersion` as the result being judged.

- A labelled trace counts once, when its current labels agree and share one `split`.
- At least 50 human `PASS` and 50 human `FAIL` in total across train, dev and test.
- TPR and TNR are computed on test only. Both are at least 80%. Aim above 90%.
- Every counted test trace needs a judge line. A missing line means not trusted.
- A zero denominator means not trusted.
- A judge line with a different split means not trusted.

**Blocked.** While the current labels hold fewer than 20 `PASS` or 20 `FAIL`, build no judge prompt. The run writes the judge's results as `UNPROVEN` with the label counts in `reason`.

## Verdict rules

The report builds the expected set: every case, each of its failure modes, trials 1 to `plan.trials`. An expected result is one combination.

A `FAIL` is **counted** only when all of these hold. Otherwise that expected result is `UNPROVEN`.

- It is the only result for that case, failure mode and trial.
- It uses the current rubric version.
- It rests on a complete trace of that case and trial.
- Its `evaluator` matches the plan. For `human` it comes from the labels. For `judge` the judge is trusted.

The same conditions apply to a counted `PASS`.

Apply in this order. The first match is the run verdict.

1. `UNPROVEN`, exit 2: an input cannot be read or parsed, or there are no cases.
2. `FAIL`, exit 1: at least one counted `FAIL`.
3. `UNPROVEN`, exit 2: any gap below.
4. `PASS`, exit 0: every expected result is a counted `PASS`.

So a counted `FAIL` outranks `UNPROVEN`. Whatever the verdict, the report lists every gap.

Gaps

- An expected result is missing or appears twice.
- A result has an unknown ID or a verdict outside the three values, including a skip.
- A result is `UNPROVEN`, or does not meet the conditions above.
- A judge result comes from a judge that is not trusted. Its verdict is advisory.
- A rubric is incomplete or missing.
- `plan-drift`, `case-drift` or `rubric-drift`. See Approved plan.
- A recorded root `input` differs from the case, or lacks part of it (`trace-input`, see Trace events).
- A `PASS` rests on a run that did not finish (`trace-failed`) or on a shortened output (`trace-shortened`).
- A failure mode in the plan has no case in `cases.jsonl`.
- A result lacks a required field, has a wrong type or an unknown field, or names another run. It is not counted.
- A label is stale: the labeler's latest line has an older rubric version. It counts for nothing.
- A trace used as evidence is incomplete, or the trace count is wrong or unknown.
- A live run has a usage number that a ceiling needs (`cost` or `latencyMs`) and it is `null`.
- A `cost` is in another currency than `ceilings.spend`. It is never converted.

A judge never overrules a failed code check. Reaching the spend or calls ceiling stops the run, so the missing results make it `UNPROVEN`.

The report names the mode or modes it graded, in its JSON and summary. A replay grades recorded outputs, not the current code: a `PASS` in replay says nothing about a later change to a prompt, a model or the code.

`node evals/report.mjs [--run ID] [--trace-count N]`. Without `--run` it reads the newest results file. In platform mode `--trace-count` passes the independent count.

## Suite check

`check-suite.mjs` compares the suite with the approved plan, applies the plan rules to the plan with the current cases and controls, runs each code evaluator on its controls, checks rubrics, labels and recordings, and gives the project's own report tampered copies of a made-up passing run in a temporary folder.

| Finding | Effect |
|---|---|
| The suite drifted from the approved plan, a code evaluator gets a control wrong or crashes, a rubric is incomplete, a trace is incomplete or doubled, the report stays green on a tampered copy or does not pass the clean one, or a check changed the project | `FAIL` |
| A code evaluator returns `UNPROVEN`, a case and trial has no recording, a recording is of a failed run, has a shortened output or does not confirm the case's input, or a label is stale | `UNPROVEN` |
| A `human` or `judge` evaluator. It needs a person or a model call, so it is reported as not run offline, with the reason, never as proven | Not run offline makes the suite check `UNPROVEN` when nothing else fails |

## What this does not protect against

The checks catch accidents and quiet edits to what the plan fixed. They do not make a suite tamper proof. Anyone who can write to the project can still turn `FAIL` into `PASS` by:

| Edit | Why it is not caught |
|---|---|
| `plan.json` and `approved.json` together | The record is an unsigned file in the same folder |
| A results file, or reporting an older run | The report trusts result lines and does not compare their code or prompt versions with the project |
| `evaluators/`, `run.mjs`, `report.mjs`, `lib/` or `adapter.mjs` | No code is pinned. The suite check only catches an evaluator that gets a control wrong, and a report that stays green on its tampered copies |
| The output inside a recording | Recordings are added after approval. Only an `input` that disagrees with its case is caught, and `input` is optional |
| Lines in `labels.jsonl` or `judges/`: changed or deleted | Append only is a convention. For example, deleting one labeler's `FAIL` removes a disagreement, and editing judge lines can make a judge trusted |
| Rubric text at a version above `0.1` | There is no approved text for a later version |
| Removing a case or control that was added after approval | The plan does not list it |
| The number passed to `--trace-count` | It is taken as given |
| An export file given to `import-traces.mjs`, or `--labeler` | Its spans and annotator kinds are taken as given |
| A secret inside an allowed field | The allowlist picks fields, not text |
| A span that starts after its root ended, then is never exported | The root's span count was already sent |

Rubric names, owners, changelogs and any text outside the compared parts are not compared with the plan. Evaluators and the adapter are project code and are not sandboxed. Read the Git diff of `evals/` before trusting a new `PASS`.

## Trace events

`evals/traces/<run>.jsonl` for a run, kept out of Git. Recordings use the same format. Each span writes a `start` line before the work and an `end` line after it.

| Field | Type | On | Required | Allowed values |
|---|---|---|---|---|
| `event` | string | both | yes | `start`, `end` |
| `trace` | ID | both | yes | |
| `span` | ID | both | yes | Unique within the trace |
| `at` | time | both | yes | |
| `parent` | ID or null | start | yes | `null` for the one root span |
| `case` | ID | start | Root span only. Required in recordings and suite runs | The case this trace ran |
| `trial` | integer | start | Root span only. Required in recordings and suite runs | 1 to `plan.trials` |
| `kind` | string | start | yes | `request`, `model`, `parse`, `tool`, `retrieval`, `guardrail`, `delivery` |
| `name` | text | start | yes | |
| `input` | free-form object | start | no | Allowlisted fields only |
| `session` | ID | start | no | |
| `turn` | integer | start | no | 1 or more |
| `retryOf` | ID | start | no | Span this one retries |
| `versions` | object | start | on the root span | As in results |
| `status` | string | end | yes | `ok`, `error`, `timeout` |
| `output` | free-form object | end | no | A model span keeps the raw reply |
| `error` | object | end | when `status` is not `ok` | `type` text, `message` text |
| `usage` | object | end | on `model` spans | As in results |
| `documents` | ID array | end | on `retrieval` spans | Retrieved document IDs |
| `endState` | free-form object | end | no | On the root span: what actually changed |
| `truncated` | array | both | no | Objects with `field` text, for example `output.sql` or `input.rows.0.name` (a list item by position), `originalLength` integer, and for a shortened text `sha256` of the full original. For a shortened text or list |
| `dropped` | integer | both | no | Values left out of this line by the allowlist, or that could not be recorded |
| `lost` | integer | end | no | On the root span: events of this trace that could not be written |

A trace ID is never reused, because labels and judge verdicts point at it.

A trace is **complete** when every start has exactly one end, every parent exists in the same trace, there is one root, the root has `versions`, and no end has `lost` above 0. In recordings and suite runs, the root's `case` and `trial` must match the result that uses the trace. Production traces may omit them. Secrets and hidden reasoning are never recorded.

**Shortened output.** The root's `output` or `endState` is shortened when its end line has `dropped` above 0, or `truncated` names a field outside `input`. A shortened output cannot give a counted `PASS` in replay, or from a human label: the gap is `trace-shortened`. A `FAIL` still counts.

**Trace readers.** Reading `trace` includes destructuring it, spreading the arguments or serializing them. In live runs and replay, if any span has `dropped` above zero or a nonempty `truncated` list, the runner changes a trace reader's `PASS` to `UNPROVEN`. The reason names the affected spans. It leaves other verdicts and evaluators that ignore `trace` alone.

If the missing data cannot affect the check, the evaluator may export `const incompleteTraceReason = 'The password is private and the check uses only the table name'`. Only a nonblank string counts. The runner includes it in the result reason when keeping the pass. Never record a secret to satisfy a check.

**Recorded input against the case.** The root's `input` is compared with the case's `input`, key by key at every depth.

- A recorded value that differs is the gap `trace-input`, and no verdict counts. A shortened text agrees only when `originalLength` and `sha256` match the case's full text.
- Something of the case that the recording lacks, or cannot confirm, stops a `PASS` in replay: the same gap, naming the field. Add it to `tracing.record`, get the plan approved and record again. A `FAIL` still counts.
- Not seen: a field that was left out of the recording and has since been removed from the case.

**Failed runs.** When the root's end `status` is `error` or `timeout`, replay writes `UNPROVEN` with the reason `the capability did not finish: <status>`, as the live run did, and the report counts no `PASS` on that trace (gap `trace-failed`).

**Trace count.** A run has one trace for each case and trial, shared by that case's failure modes.

- Local mode: the expected count is cases times trials.
- Platform mode: the number is passed to the report from an independent source, such as a usage table. Without it the evidence is `UNPROVEN`.

## Recorded content

`tracing.record` in the plan lists field names, for example `["question", "sql", "raw"]`. It decides what is written to disk, committed in recordings and sent to Phoenix, so the owner approves it with the plan: the plan summary lists the names and where their values go. With `[]` nothing is recorded. Changing it needs a new approval. It is applied to `input`, `output` and `endState`, by the recorder, before any export, and again by the importer.

- A name is a dotted path. Only that field is kept, at every depth: `user` alone keeps no key inside an object, `user.id` keeps one. Lists are looked through, so `rows.name` applies to each item.
- Text is shortened to 4,000 characters and a list to 1,000 items, both noted in `truncated`. A shortened text also states the `sha256` of its full original. A text with a removed `<think>` block states none, and a field that was left out is never hashed: a hash of a short private value can be guessed. `<think>` blocks are removed, and keys such as `thinking` and `reasoning` are never kept.
- Error messages are not recorded unless the app's recorder is created with `errorMessages: true`.
- The allowlist picks fields. It does not search text for secrets.

## Recordings

`evals/recordings/<name>.jsonl`, committed. They give replay its source in a fresh checkout.

- Trace event lines, with `case` and `trial` on every root span.
- Exactly one trace for each case and trial, across all files.
- Only sanitized content the owner approved.
- An imported platform export lands in this same format. See Platform export.

```jsonl recordings
{"event": "start", "trace": "rec-revenue-1", "span": "s1", "parent": null, "kind": "request", "name": "generate-sql", "case": "revenue-by-customer", "trial": 1, "at": "2026-12-22T08:00:00Z", "input": {"question": "Revenue per customer"}, "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}}
{"event": "start", "trace": "rec-revenue-1", "span": "s2", "parent": "s1", "kind": "model", "name": "write-sql", "at": "2026-12-22T08:00:00Z"}
{"event": "end", "trace": "rec-revenue-1", "span": "s2", "status": "ok", "at": "2026-12-22T08:00:01Z", "output": {"raw": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id"}, "usage": {"inputTokens": 210, "outputTokens": 48, "cost": null, "latencyMs": 12}}
{"event": "end", "trace": "rec-revenue-1", "span": "s1", "status": "ok", "at": "2026-12-22T08:00:01Z", "output": {"sql": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id", "note": "One total per customer"}}
{"event": "start", "trace": "rec-sql-step-1", "span": "s1", "parent": null, "kind": "model", "name": "write-sql", "case": "revenue-sql-step", "trial": 1, "at": "2026-12-22T08:00:01Z", "input": {"question": "Revenue per customer", "schema": "customers(id, name); orders(id, customer_id, total)"}, "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}}
{"event": "end", "trace": "rec-sql-step-1", "span": "s1", "status": "ok", "at": "2026-12-22T08:00:02Z", "output": {"raw": "SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers"}, "usage": {"inputTokens": 230, "outputTokens": 48, "cost": null, "latencyMs": 11}}
```

## Platform export

The importer refuses with exit 2 when `plan.json` is not the approved plan. It keeps the fields of `tracing.record`. Only Phoenix has a converter, `evals/import-traces.mjs --export FILE [--labeler NAME]`, copied when `tracing` is `platform` and `phoenix`. Other platforms need the same trace and label formats, and no converter is provided. Phoenix 23.2.0 was tried with and without authentication. Other versions were not tried.

The file is `{ "spans": [...], "annotations": [...] }`: the elements of Phoenix's span list and span annotation list, all pages. The importer reads the file only. Exit 0 all imported, 1 something rejected, 2 bad input.

Span attributes it reads, beside OpenInference's: `eval.kind`, `eval.case`, `eval.trial`, `eval.versions.*`, `eval.status`, `eval.documents`, and `eval.spans` on the root, which is the number of spans the trace started. A span failed when the OpenTelemetry status or `eval.status` says so. `evals/phoenix.mjs` sets them. A trace is rejected when a span has no end, a parent is missing, a span is listed twice, the count differs, the root has no versions or a kind cannot be mapped. A second trace for a case and trial is rejected, and nothing is overwritten.

An annotation becomes a label only when `annotator_kind` is `HUMAN`, it is on the root span, its name is `<failure-mode-id>-v<MAJOR.MINOR>` for a known failure mode and a version not above the rubric file's, its label is `PASS` or `FAIL`, and it has an explanation (the note) and a labeler (`user_id`, `metadata.labeler` or `--labeler`). `metadata.split` becomes `split`. The label ID comes from the annotation ID and its update time.

Phoenix stores annotation times to whole seconds. Compare edits by time for each trace, failure mode and labeler. Only a HUMAN annotation on the root of an imported trace can change its label. It needs a nonblank ID, a time with a zone, a labeler and a known failure mode with a valid version no newer than the rubric. Reject any annotation that fails these checks without withdrawing anything.

Keep eligible edits in time order even when their content is refused. Report each refusal with its reason. A missing or nonbinary label, a missing or blank text note, or conflicting labels, notes or splits at one time all qualify. A refusal wins a tie. A complete annotation that differs from the stored label at the same time in label, note, split or rubric version is also refused.

- If the newest edit is refused and is at least as recent as the counting label, append one withdrawal at the refused edit's time. With no counting label there is nothing to withdraw.
- A complete label earlier in the same export enters the history and is then withdrawn if the newest edit is refused. A strictly newer complete label wins over a refusal, regardless of file order.
- Reject an older export without withdrawing anything. Repeating a refused export still reports the refusal and adds nothing.

A pending withdrawal makes the human result `UNPROVEN`. Ask the same person to label again at a later time and import again. Exclude the trace from agreement, judge counts, trust, metrics and prompt examples for that failure mode, even if another person labelled it. A dev or test trace stays held out of prompts.

## Labels

`evals/labels.jsonl`. A person writes these, before seeing any judge verdict. Lines are only appended. For the same trace, failure mode and labeler, the latest `at` wins, so confirming or relabelling means adding a line.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `id` | ID | yes | |
| `trace` | ID | yes | |
| `failureMode` | ID | yes | |
| `case` | ID | no | |
| `labeler` | text | yes | |
| `label` | string | yes | `PASS`, `FAIL` |
| `note` | text | yes | What the labeler saw |
| `rubricVersion` | string | yes | |
| `split` | string | no | `train`, `dev`, `test`. Needed for a label to count toward judge trust |
| `at` | time | yes | |

A withdrawal line has exactly six fields. For example:

```json
{"id":"w-123","trace":"rec-revenue-1","failureMode":"wrong-join","labeler":"owner","at":"2026-12-22T10:00:00Z","withdrawn":true}
```

The first five fields have the same types as on a label. `withdrawn` must be the boolean `true`. Use the refused edit’s time. A withdrawal wins ties for that trace, failure mode and labeler across rubric versions. Only a strictly newer label from that person clears it. Every withdrawal must be cleared before agreement can count. The importer reports new withdrawals separately in `added.withdrawals`.

A label is stale when the labeler's latest line for that trace and failure mode has an older `rubricVersion` than the rubric file.

```jsonl labels
{"id": "l1", "trace": "rec-revenue-1", "failureMode": "wrong-join", "case": "revenue-by-customer", "labeler": "owner", "label": "PASS", "note": "Totals match the sales report", "rubricVersion": "0.1", "at": "2026-12-22T10:00:00Z"}
{"id": "l2", "trace": "rec-revenue-1", "failureMode": "note-contradicts-sql", "case": "revenue-by-customer", "labeler": "owner", "label": "PASS", "note": "The note matches the grouping", "rubricVersion": "0.1", "split": "dev", "at": "2026-12-22T10:05:00Z"}
```
