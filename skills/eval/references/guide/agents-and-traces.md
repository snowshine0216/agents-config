# Agents and traces

Read this when the capability has components, tools, several turns or several agents.

Follows ideas from the course "Evaluating AI Systems" by Marina Wyss (github.com/MarinaWyss/evaluating-ai-systems), in our own words.

## Components

Score the final outcome and each part separately, so you know where a failure starts.

| Part | Check |
|---|---|
| Retrieval | Recall and ranking metrics. See [evaluate-rag.md](../upstream/evaluate-rag.md) |
| Generation | Is every claim supported by what was retrieved? |
| Tools | Right tool, right arguments, result used correctly |
| End to end | Did the user get what was asked for? |

An action goes wrong in four ways: wrong action, wrong details, missing step, prohibited action.

## Outcome before path

Check the end state first, then the path. A forbidden action fails even when the end state is right.

For the path, look for: steps that work (good), right steps in the wrong order, and a result obtained but not carried forward.

| Metric | Meaning |
|---|---|
| Task success | The end state is correct |
| Trajectory efficiency | Shortest known path divided by steps taken. Undefined when the shortest path is unknown |
| Redundancy | Unneeded actions divided by all actions |
| Step accuracy | Correct observable decisions divided by decidable ones. Hidden reasoning is not recorded |

## What production should log

Code version, model snapshot, prompts, parameters, tool calls, outputs, retrieved data, errors, guardrail actions, tokens, cost and latency. Exact format: [contracts.md](../contracts.md).

## Conversations

Start with one PASS or FAIL for the whole conversation.

**Grader warning: the evidence may be earlier.** An action at turn 6 can look wrong on its own when the lookup that justifies it happened at turn 2. Always grade with the whole history.

Then look for two failures across turns:

- **Instruction drift:** it forgets an instruction. For example, it was told to wait, then acts two turns later.
- **Context loss:** it forgets a fact. For example, it asks again for an order number already given.

| Test type | How | Watch |
|---|---|---|
| Single turn | Shrink the failure to one message when you can. Cheapest | |
| N-1 replay | Give the recorded history and generate only the next turn | History may not match the new version |
| Simulated user | A model plays the user | Needs a turn cap and an approved budget |

## Several agents

A checklist for reading traces. It says nothing about how often each happens.

- **System design:** repeating steps, not knowing when to stop, ignoring the task spec.
- **Misalignment:** the reasoning an agent states does not match its action, or it goes ahead without asking for clarification.
- **Verification:** checking the wrong thing, not checking at all, or stopping too early.

## Recording with the suite

`evals/trace.mjs` records for the suite and for an instrumented app. Wrap few places: the user entry point, the one function that calls the model, the tool dispatcher and final delivery. Instrumenting the app changes product code, so it needs separate approval.

```js
const recorder = createRecorder({ path: 'logs/traces.jsonl', allow: ['question', 'answer', 'raw'] });
await recorder.run({ name: 'ask', input: { question }, versions }, async (span) => {
  const raw = await recorder.span({ kind: 'model', name: 'write' }, async (s) => {
    const reply = await model(question);
    s.set({ output: { raw: reply } });
    return reply;
  });
  const answer = recorder.parse('read', raw, JSON.parse);
  span.set({ output: answer });
  return answer;
});
```

- Only named fields are kept, at every depth. `user.id` keeps that key only. The suite takes its names from `tracing.record` in the approved plan, so the owner approves what is saved. Give an instrumented app the same list.
- Name fields, never secrets. A secret typed inside an allowed text field is recorded. There is no pattern search for secrets.
- Error messages are left out. Keys such as `thinking` and `reasoning`, and `<think>` blocks in text, are never kept.
- A `PASS` cannot count on a failed run, on an output that was cut or had fields left out, or on a recording that lacks part of its case's input. Name every input field of the cases and every field an evaluator reads.

## Phoenix

Use it when the project wants monitoring and labeling in a web screen.

Reading `trace` includes destructuring it, spreading the arguments or serializing them. In live runs and replay, if any span has `dropped` above zero or a nonempty `truncated` list, the runner changes a trace reader's `PASS` to `UNPROVEN`. The reason names the affected spans. It leaves other verdicts and evaluators that ignore `trace` alone.

If the missing data cannot affect the check, the evaluator may export `const incompleteTraceReason = 'The password is private and the check uses only the table name'`. Only a nonblank string counts. The runner includes it in the result reason when keeping the pass. Never record a secret to satisfy a check.

**What was tried**, on 22 December 2026 with `@arizeai/phoenix-otel` 3.1.1 and made-up data:

- A local Phoenix 23.2.0 (Python `arize-phoenix`), without authentication. All 3 traces and 15 spans sent by `evals/phoenix.mjs` were listed back, 200 of 200 document IDs were kept, and no planted secret was stored.
- The export snippet below, unchanged, over several pages of both lists.
- Labels posted through the REST API (`POST /v1/span_annotations`). A name with a dot, `wrong-join-v0.1`, was accepted.
- The import: 3 traces and 2 `HUMAN` labels, the `LLM` annotation rejected, nothing added the second time, and the report gave `FAIL` with 2 pass and 1 fail, as planted.
- Outages only against a local fake collector: healthy, HTTP 500, down and hanging, all without affecting the wrapped work.
- With authentication on, requests without a key got 401. Sending with a missing or wrong key showed one failure at shutdown and left the app running normally. API keys worked for sending, export and REST labels. Phoenix filled `user_id`, so `--labeler` was unnecessary. With `PHOENIX_TELEMETRY_ENABLED=false` the page loaded neither Scarf nor Reo.dev.

**Still untested** are hand labelling in the web page, outages of a real server and other Phoenix versions. The setup rules below were not tried beyond the checks listed above.

### Setup rules

| Topic | Rule |
|---|---|
| Node | `@arizeai/phoenix-otel` needs Node 22.15 or later. Add it to the target project as an optional dependency, after approval |
| Code | `evals/phoenix.mjs`: `createPhoenixSink` gives the recorder its `write`. The app runs without the package or the server. It sends to the HTTP address, `http://localhost:6006` (`http://127.0.0.1:6006`) by default, not to the gRPC port. Call `shutdown()` before exit |
| Masking | The recorder's allowlist masks before export. The sink registers no instrumentations and no global provider, so nothing else is sent through it. Prove it with a planted test value. Do not rely on `OPENINFERENCE_HIDE_*` alone |
| Dev and prod | One Phoenix project each, for example `my-app-dev` and `my-app-prod` |
| Security | Authentication is **off by default**. Turn it on, set `PHOENIX_SECRET`, change the default admin password and create API keys before any real data |
| Outbound data | With `PHOENIX_TELEMETRY_ENABLED` unset or `true`, the web page loads Scarf and Reo.dev trackers (seen in the HTML served by 23.2.0). Set `PHOENIX_TELEMETRY_ENABLED=false` |
| Monitoring | Charts cover errors, latency, tokens, cost and label scores. No alerting was found |

### What `status()` can tell

`available` means only that the package loaded. With the server down it still reads `{ available: true, failures: 0 }`. A lost batch is counted only when the flush at `shutdown()` fails: one that was refused earlier may never show. So never take `status()` as proof that traces arrived. Compare their number with an independent source and pass it to the report as `--trace-count`.

### Keeping and labeling production traces

1. Decide what is stored, what is masked, who has access and when it is deleted.
2. Review every known failure and complaint, plus a random sample. Report the two groups separately, because the first is biased towards failures.
3. Label **the root span** with one annotation per rubric, before seeing any judge verdict: name `<failure-mode-id>-v<version>` (for example `wrong-join-v0.1`), label `PASS` or `FAIL`, and the note in the explanation.
4. Export the spans and the span annotations to one file, following every page:

```js
// Tried unchanged against Phoenix 23.2.0 without authentication. Check other versions.
const get = async (path, cursor = null, all = []) => {
  const url = `${process.env.PHOENIX_URL}${path}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.PHOENIX_API_KEY}` } });
  if (!res.ok) throw new Error(`Phoenix answered ${res.status}`);
  const page = await res.json();
  const found = [...all, ...page.data];
  return page.next_cursor ? get(path, page.next_cursor, found) : found;
};
const project = '/v1/projects/my-app-prod';
const spans = await get(`${project}/spans?limit=100`);
const ids = spans.filter((s) => !s.parent_id).map((s) => `span_ids=${s.context.span_id}`);
// Ask for a few hundred IDs at a time if the address grows too long.
const annotations = await get(`${project}/span_annotations?${ids.join('&')}&limit=100`);
writeFileSync('export.json', JSON.stringify({ spans, annotations }));
```

The raw export holds everything Phoenix holds. Keep it outside Git and delete it after the import.

5. Import it: `node evals/import-traces.mjs --export export.json`. It reads the file only.
6. Read the new files, then commit what the owner approves. Turn useful failures into cases.

### What the importer does

- Traces with a case and trial go to `evals/recordings/`. Other production traces go to `evals/labelled/`: they back labels, and the report does not read them.
- It rejects, with a reason: a span with no end, a missing parent, a span listed twice, fewer spans than the root states, a span kind it cannot map, and a second trace for a case and trial. Nothing that exists is overwritten.
- Only a `HUMAN` annotation becomes a label. A judge or code annotation never does.
- `split` for judge work comes from the annotation's metadata. The labeler is the user ID. Without authentication it is `null`, so pass `--labeler NAME` when one person labelled.

### Limits

- The importer needs what `evals/phoenix.mjs` sends: the span count on the root and the versions. Spans from other instrumentation are rejected.
- The span count comes from the application, so a span that started after its root ended is not counted.
- Exports can be lost during outages. Compare the number of traces with an independent source, such as a usage table, and pass it as `--trace-count`. A gap is `UNPROVEN`.
- Deleting or clearing an annotation in Phoenix does not remove a label. Add a new label instead.
- Phoenix stores annotation times to whole seconds. The importer rejects an older export without changing labels. If the newest annotation has the same time but a different label, note, split or rubric version, the importer rejects it and appends one withdrawal. Repeating that export still exits 1 and adds nothing. The human result is `UNPROVEN`. The trace is excluded from agreement, judge counts, trust, metrics and prompt examples for that failure mode, even if another person labelled it. Ask the same person to label it again in Phoenix at a later time and import again. A dev or test trace stays held out of prompts.

## Other platforms

Langfuse and other platforms need the same converted format, set out in [contracts.md](../contracts.md). No converter is provided.
