# Shared trust-loop corrections

Canonical ledger for the shared checkout, using the location returned by `discoverRecords` (no existing ledger was found). Execute `node --test tests/trust-loop/*.test.mjs` locally and in verification; the suite includes the targeted mutation witnesses.

| ID | Date | Observed defect | Executed safeguard and evidence |
|---|---|---|---|
| F3 | 2026-12-18 | Dedicated zero-test commands earned LOCAL_PASS. | `tests/trust-loop/enforcement.test.mjs`: zero-test control, typed dedicated results, failing and omitted runners, combined proof, per-invocation isolation. `tests/trust-loop/correction-mutations.test.mjs`: F3-exit-only, F3-skipped, F3-identity. Require runner-produced check-v1 evidence with exact identity and named unskipped passing assertions. |
| F6 | 2026-12-18 | Explicit English/Chinese planning restrictions were classified as implementation. | `tests/trust-loop/routing.test.mjs`: explicit English and Chinese restrictions dominate intake; reassessment requires literal approval. Mutation F6-restriction. |
| F7 | 2026-12-18 | Comments counted as a policy caller and static configuration suggested enforcement. | `tests/trust-loop/enforcement.test.mjs`: comments, strings, filenames, unused imports, actual native caller; combined required-check omission. Mutation F7-reference. `staticallyWired` is discovery only; `enforced` remains false and `runtimeExecution` UNPROVEN absent runtime observation. |
| EVAL-1 | 2026-12-22 | A refused Phoenix edit left a human PASS in the report. | At `f2ac01d`, `node --test tests/repo/eval-refused-change.test.mjs` failed on blank notes, cleared labels, clashes and ordering. The passing controls cover identity, time, rubric eligibility, replay and recovery. |

Failing-first logs, passing controls and mutation results are retained in `/Users/snow/Work/agent/shared-findings-20261218/`. A local unsigned result cannot authenticate its producer. Live Claude/Codex/Antigravity scenario probes are not covered by these deterministic tests; all unobserved client/scenario pairs remain UNPROVEN. Independent review must bind to the final candidate.

Independent review follow-up: F6 also covers “Planning only”, “Only plan … no implementation”, “do not edit any code” and “只制定计划，暂不编码”; F7 resolves relative imports against the canonical target instead of comparing basenames. Both additional controls failed first (`review-red.log`). The F7-same-basename mutation proves the exact-path guard. Full rerun: `review-final.log`; independent re-review required on refreshed candidate hashes.
