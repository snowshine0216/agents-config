# Contracts

Exact formats for the files an eval suite reads and writes. The examples describe one suite for a SQL generator.

Files live in the target project under `evals/`. If the project already has an eval format, follow it and keep the same meanings.

## Common rules

| Rule | Value |
|---|---|
| Encoding | UTF-8. JSONL means one JSON object per line, no blank lines |
| ID | String matching `^[a-z0-9][a-z0-9-]*$`, unique within its kind |
| Time | ISO 8601 in UTC, for example `2026-12-22T09:00:00Z` |
| Unknown field | Rejected. Only the free-form objects below may hold any keys |
| Unknown number | `null`. Never write `0` for "not measured" |
| "text" type | Non-empty string |
| Required column | `yes`, `no`, or the condition that makes it required |

## Exit codes

| Code | Plan check | Suite check and report |
|---|---|---|
| 0 | Plan is valid | `PASS` |
| 1 | Plan breaks a rule | `FAIL` |
| 2 | Input cannot be read, is not JSON, or has an unknown `schema` | `UNPROVEN`, or bad input |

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
| `trials` | integer | yes | 1 or more. Runs of each case |
| `failureModes` | array | yes | At least one |
| `cases` | array | yes | At least one. Fields under cases.jsonl |
| `controls` | array | yes | Fields under controls |

`tracing`

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `mode` | string | yes | `local` or `platform` |
| `platform` | string | when `mode` is `platform` | `phoenix`, `langfuse`, `opentelemetry`, `other` |
| `instrument` | text array | yes | Product files to change. Empty means none. Each needs separate approval |

`ceilings`. All four are hard limits and must be stated. The default live budget is zero.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `spendUsd` | number | yes | 0 or more, per run |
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
| `evaluator.humanLabels` | object | when `type` is `judge` | `pass` and `fail` integers, each 20 or more |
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

- Every `failureModes` ID used by a case or control exists.
- Each failure mode has an `outcome` case, and a `component` case when its `component` is not null.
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
  "tracing": {"mode": "local", "instrument": []},
  "errorAnalysis": {"tracesRead": 30, "shortfall": "Only 30 recorded questions exist"},
  "ceilings": {"spendUsd": 0, "calls": 0, "retries": 0, "requestTimeoutMs": 30000},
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
    }
  ],
  "cases": [
    {"id": "revenue-by-customer", "failureModes": ["wrong-join"], "level": "outcome", "type": "single-turn", "source": "real", "input": {"question": "Revenue per customer"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}},
    {"id": "revenue-sql-step", "failureModes": ["wrong-join"], "level": "component", "component": "write-sql", "type": "single-turn", "source": "owner", "input": {"question": "Revenue per customer", "schema": "customers(id, name); orders(id, customer_id, total)"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}}
  ],
  "controls": [
    {"id": "join-on-order-id", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "FAIL", "output": {"sql": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id"}},
    {"id": "join-by-subquery", "failureMode": "wrong-join", "case": "revenue-by-customer", "expect": "PASS", "output": {"sql": "SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers"}}
  ]
}
```

## Plan digest

The digest is the SHA-256, in lowercase hex, of the exact bytes of the plan that was checked. Any edit, even to spacing, makes a new digest and needs a new approval. A digest shows the plan did not change. It does not show that a person approved it.

## cases.jsonl

`evals/cases.jsonl`, one case per line, same objects as `plan.cases`.

| Field | Type | Required | Allowed values |
|---|---|---|---|
| `id` | ID | yes | |
| `failureModes` | ID array | yes | At least one |
| `level` | string | yes | `outcome` or `component` |
| `component` | text | when `level` is `component` | |
| `type` | string | yes | `single-turn`, `n-1-replay`, `simulated-user` |
| `source` | string | yes | `real`, `owner`, `synthetic` |
| `input` | free-form object | yes | What the capability receives |
| `expected` | free-form object | no | Reference data for the evaluator |
| `history` | array | when `type` is `n-1-replay` | Objects with `role` and `content` text |
| `maxTurns` | integer | when `type` is `simulated-user` | 1 or more |

```jsonl cases
{"id": "revenue-by-customer", "failureModes": ["wrong-join"], "level": "outcome", "type": "single-turn", "source": "real", "input": {"question": "Revenue per customer"}, "expected": {"rows": [["Ada", 300], ["Lin", 50]]}}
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
```

## Evaluator interface

`evals/evaluators/<failure-mode-id>.mjs` exports `evaluate({ case, output, trace })`. `trace` is the array of events, empty for a control. It returns `{ verdict, reason }`, where `verdict` is `PASS`, `FAIL` or `UNPROVEN` and `reason` is text. It returns `UNPROVEN` when it lacks what it needs. It must not call a paid service unless the ceilings allow it.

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
| `evaluator` | string | yes | `code`, `human`, `judge` |
| `rubricVersion` | string | yes | Version of the rubric file used |
| `trace` | ID or null | yes | `null` only with `UNPROVEN` |
| `mode` | string | yes | `replay` (recorded replies) or `live` |
| `versions` | object | yes | `code`, `prompt`, `model`, `settings` text. Use `unknown` when unknown |
| `usage` | object | yes | `inputTokens`, `outputTokens`, `costUsd`, `latencyMs`, each number or null |
| `judge` | object | when `evaluator` is `judge` | `model` text, `promptVersion` text, `trusted` boolean, `reasoning` text |
| `at` | time | yes | |

```jsonl results
{"run": "r1", "case": "revenue-by-customer", "failureMode": "wrong-join", "trial": 1, "verdict": "PASS", "reason": "Rows match", "evaluator": "code", "rubricVersion": "0.1", "trace": "t1", "mode": "replay", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}, "usage": {"inputTokens": 210, "outputTokens": 48, "costUsd": null, "latencyMs": 12}, "at": "2026-12-22T09:00:01Z"}
{"run": "r1", "case": "revenue-sql-step", "failureMode": "wrong-join", "trial": 1, "verdict": "PASS", "reason": "Rows match", "evaluator": "code", "rubricVersion": "0.1", "trace": "t2", "mode": "replay", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}, "usage": {"inputTokens": 230, "outputTokens": 48, "costUsd": null, "latencyMs": 11}, "at": "2026-12-22T09:00:02Z"}
```

## Verdict rules

The report builds the expected set: every case, each of its failure modes, trials 1 to `plan.trials`.

Apply in this order. The first match is the run verdict.

1. `UNPROVEN`, exit 2: an input cannot be read or parsed, or there are no cases.
2. `FAIL`, exit 1: at least one expected result has a counted `FAIL`.
3. `UNPROVEN`, exit 2: any of these.
   - An expected result is missing or appears twice.
   - A result has an unknown ID or a verdict outside the three values, including a skip.
   - A result is `UNPROVEN`.
   - A judge result has `trusted` false. Its verdict is advisory and never counts.
   - A result or label uses an older rubric version, or a rubric is incomplete.
   - A trace used as evidence is incomplete.
   - A live run has a usage number that a ceiling needs and it is `null`.
4. `PASS`, exit 0: everything else.

A counted `FAIL` is one from a code or human evaluator, or from a trusted judge. A judge never overrules a failed code check. A human result without a current label is `UNPROVEN`. Reaching a ceiling stops the run, so the missing results make it `UNPROVEN`.

A judge is trusted only when its held-out test has at least 50 human `PASS` and 50 human `FAIL` labels across all splits, and TPR and TNR on test are both at least 80%. Aim above 90%.

## Trace events

`evals/traces/<run>.jsonl`, kept out of Git. Each span writes a `start` line before the work and an `end` line after it.

| Field | Type | On | Required | Allowed values |
|---|---|---|---|---|
| `event` | string | both | yes | `start`, `end` |
| `trace` | ID | both | yes | |
| `span` | ID | both | yes | Unique within the trace |
| `at` | time | both | yes | |
| `parent` | ID or null | start | yes | `null` for the one root span |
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
| `truncated` | array | both | no | Objects with `field` text and `originalLength` integer |

A trace is complete when every start has exactly one end, every parent exists in the same trace, there is one root, the root has `versions`, and the number of traces equals an independent count such as usage rows. Secrets and hidden reasoning are never recorded.

```jsonl trace
{"event": "start", "trace": "t1", "span": "s1", "parent": null, "kind": "request", "name": "generate-sql", "at": "2026-12-22T09:00:00Z", "input": {"question": "Revenue per customer"}, "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}}
{"event": "start", "trace": "t1", "span": "s2", "parent": "s1", "kind": "model", "name": "write-sql", "at": "2026-12-22T09:00:00Z"}
{"event": "end", "trace": "t1", "span": "s2", "status": "ok", "at": "2026-12-22T09:00:01Z", "output": {"raw": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id"}, "usage": {"inputTokens": 210, "outputTokens": 48, "costUsd": null, "latencyMs": 12}}
{"event": "end", "trace": "t1", "span": "s1", "status": "ok", "at": "2026-12-22T09:00:01Z", "output": {"sql": "SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id"}}
{"event": "start", "trace": "t2", "span": "s1", "parent": null, "kind": "model", "name": "write-sql", "at": "2026-12-22T09:00:01Z", "versions": {"code": "9f2c1a0", "prompt": "3", "model": "model-2026-11-01", "settings": "temperature=0"}}
{"event": "end", "trace": "t2", "span": "s1", "status": "ok", "at": "2026-12-22T09:00:02Z", "output": {"raw": "SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers"}, "usage": {"inputTokens": 230, "outputTokens": 48, "costUsd": null, "latencyMs": 11}}
```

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
| `split` | string | no | `train`, `dev`, `test`. Needed for judge work |
| `at` | time | yes | |

A label with an older `rubricVersion` than the rubric file is stale.

```jsonl labels
{"id": "l1", "trace": "t1", "failureMode": "wrong-join", "case": "revenue-by-customer", "labeler": "owner", "label": "PASS", "note": "Totals match the sales report", "rubricVersion": "0.1", "at": "2026-12-22T10:00:00Z"}
```
