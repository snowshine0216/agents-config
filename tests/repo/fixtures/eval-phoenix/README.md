# Captured Phoenix export

`real-export.json` is copied unchanged from a local Phoenix server, captured on 22 December 2026.

- Phoenix 23.2.0 (Python `arize-phoenix`), no authentication.
- `@arizeai/phoenix-otel` 3.1.1, sending through `evals/phoenix.mjs`.
- Made-up data only: 3 traces, 15 spans, 3 annotations posted through the REST API.
- Exported with the snippet in `skills/eval/references/guide/agents-and-traces.md`.

Do not edit it by hand: `eval-phoenix-real.test.mjs` reads it as the server wrote it.
