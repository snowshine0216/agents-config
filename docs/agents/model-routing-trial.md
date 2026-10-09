# Model-routing cost and quality pilot

Completed 2026-10-09. Implementation presets were Luna High and Sol High; independent Standards and Spec review used Sol High in both variants. Shared cache, Ship, six source inputs and role controls were unchanged.

Each experimental variant retained its assigned implementation model for up to three attempts, to measure repairs under the same preset. This differs from the production policy's Sol escalation after two unresolved failures; the pilot measures fixed presets rather than the entire production routing workflow.

| Task | Luna result / attempts | Sol result / attempts | Luna total estimated credits | Sol total estimated credits | Luna time | Sol time |
|---|---|---|---:|---:|---:|---:|
| escalation-threshold | passed / 1 | passed / 1 | 1.91 | 4.27 | 149.9s | 138.1s |
| ticket-plan | passed / 2 | passed / 1 | 4.94 | 2.95 | 298.8s | 165.5s |
| active-context | passed / 3 | passed / 1 | 14.51 | 7.10 | 661.3s | 253.1s |
| whitespace | failed / 3 | failed / 3 | 11.11 | 15.49 | 904.1s | 1024.0s |

## Findings

Luna saved about 55% on the mechanical off-by-one task, with one successful attempt in each variant. On the ticket-plan feature it cost about 68% more after repairs and review; on runtime-context logic it cost about 104% more and took three attempts versus one. Both variants failed final important review on the whitespace-sensitive mapping task after three attempts. That negative result is retained, not counted as successful delivery.

For ticket-plan, Luna coding was 0.24 estimated credits versus Sol 0.90, but Luna review totaled 4.71 versus Sol 2.05. Cheaper coding did not mean cheaper accepted work.

The mapping trial exposed a remaining compatibility gap: whitespace-sensitive patch IDs can reject valid cherry-picks when unchanged surrounding context has different whitespace or final-newline markers. Passing the existing acceptance tests did not settle that contract. The production mapping helper was unchanged by this pilot; resolving this conservative rejection needs a focused follow-up with stronger positive regression cases.

The 2026-10-10 Ship follow-up repairs that gap by replaying the worker change onto the integration parent in a disposable Git object store, then comparing the resulting tree with the actual integrated tree. Three real cherry-pick regressions fail on the pilot revision and pass on the repair; wrong-location edits, a changed-line newline mismatch and the existing indentation mismatch remain rejected. The pilot results above remain the original experimental outcomes. The whitespace fixture's source and tests are pinned to the pilot baseline so subsequent reruns retain its original defect.

## Recommendation

Use Sol High for requirements, architecture, review, integration and nontrivial feature/state/history/validation work. Use Luna High selectively for mechanical changes with clear contracts and mature acceptance checks. Escalate when repair/review exposes complexity; do not reduce reviewer strength to recover savings. The installed routing defaults are unchanged; these are pilot recommendations for a separately accepted policy adjustment.

## Evidence and limits

These are measured per-response native tokens/time and estimated Standard credits using [current official rates](https://learn.chatgpt.com/docs/pricing#token-rates). Cached input is discounted; reasoning tokens are part of output and are not added again. This is not a billing receipt or included-plan allowance estimate.

One pair per task is a small controlled pilot, with stochastic output, reviewer and cache/order effects. It is not a production benchmark or a universal capability ranking. Tests were unchanged and oracle hashes matched within each pair. The later three pairs used opaque repository names; the initial whitespace pair's paths exposed the model variant. Totals include implementation, repair and both review axes; they exclude harness development, controller work and the separately retained environment-failure runs/native preflight. Outer OS isolation denied shared writes and shared source/config reads; each before/after fingerprint matched.

Raw private receipts, native observations and token provenance: /Users/snow/.codex/model-routing-trials/20261009-pilot. Source-code task/test preimages are in each disposable fixture. The two initial nested-sandbox failures are under environment-failure-whitespace-{luna,sol}.
