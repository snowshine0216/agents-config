---
name: diagnosing-bugs
description: Diagnose reported failures and performance regressions with falsifiable evidence. Use whenever the user asks whether something is a product or prod issue versus environment/configuration, asks for root cause or RCA, asks whether behavior is a regression, asks for the causation PR or which change introduced an issue, or reports something broken, throwing, failing, flaky, or slow. Default to diagnosis-only unless the user explicitly asks for a fix. Do not use for routine code explanation, prospective QA planning, or implementation with no reported failure.
---

# Diagnosing Bugs

Use a tight feedback loop and discriminating evidence to reach a calibrated finding. A plausible story, nearby guard, blame result, or linked PR is a lead, not a conclusion.

When exploring a codebase, read its `CONTEXT.md` and relevant ADRs when present.

## Choose the requested outcome

- **Diagnosis-only:** investigate and report the evidence-calibrated finding, then stop. This includes “check if it is a product issue,” “find the RCA,” and “which PR caused this” unless the user also requests a change.
- **Diagnosis and fix:** continue through test-first repair only when the user explicitly asks to fix, implement, or patch the problem.
- If the intent is ambiguous, take the diagnosis-only branch. A finding does not authorize code changes.

In defect context, interpret “prod issue” as product issue versus environment/configuration issue. If it appears to mean an incident in the production environment, state that interpretation before investigating.

## Redact evidence

Redact secrets from commands, output, and artifacts before showing or saving them. Use `<REDACTED>` and keep credentials in environment variables. If redaction removes evidence required to distinguish hypotheses, explain the limitation and request a safe artifact.

## Phase 1 — Build a tight signal

Create a pass/fail signal that exercises the user’s exact symptom. Prefer, in order:

1. a failing test at the affected seam;
2. a curl, CLI, or fixture replay with an explicit expected result;
3. a headless browser assertion over UI, console, or network state;
4. a small harness, property loop, or high-reproduction stress loop;
5. an old/new differential or `git bisect run` harness;
6. the structured human loop in `scripts/hitl-loop.template.sh`.

Tighten it until it is red-capable, deterministic (or has a measured high reproduction rate), fast, and agent-runnable. Run it and preserve the redacted invocation and result.

For a historical incident that cannot be rerun, assemble the smallest evidence packet that can discriminate explanations: exact versions/deployments, request or input, observed output, timestamps, logs/traces, and known-good comparison. Mark non-runnable claims as evidence gaps; do not manufacture a live loop.

If neither a runnable signal nor discriminating historical evidence is available, report what is missing and the next artifact needed. The causal status remains unresolved.

## Phase 2 — Reproduce and minimise

Confirm the signal shows the reported symptom rather than a nearby failure. Remove inputs, callers, configuration, data, and steps one at a time until each remaining element is load-bearing.

Separate the investigation ledger into:

- observed facts;
- the source of the expected contract;
- inferences;
- unknowns.

Before classifying product scope, regression history, root cause, or a causation PR, read [the causal-attribution reference](references/causal-attribution.md). It defines the two independent classification axes, proof gates, candidate-change roles, and conclusion contract.

## Phase 3 — Compete hypotheses

Generate 3–5 ranked, falsifiable hypotheses. For each, state a prediction and the cheapest observation that would distinguish it from the others.

Run at least one **discriminating test**: its result must support the leading hypothesis while falsifying viable alternatives. Change one variable at a time. Prefer debugger inspection, boundary probes, or tagged targeted logs such as `[DEBUG-a4f2]`; for performance work, establish a measured baseline and profile or bisect.

Trace the supported mechanism end-to-end from trigger and state transformation through the guard/business rule to the persistence or output consumer that produces the user-visible symptom. A proven guard or exception line without that consumer trace has causal status **`proximal-mechanism`**, not `established`.

## Phase 4 — Investigate change history when requested

Only hunt for an introducing change after establishing an equivalent good/bad boundary. Inspect each candidate’s parent diff, merge and deployment lineage, mechanism, downstream consumer effect, and counterfactual or differential evidence. Label its role using the causal-attribution reference.

Ticket links, PR descriptions, code comments, search results, and blame identify candidates. They do not prove which change introduced the behavior.

When asked whether a repair, hotfix, or duplicate ticket agrees with an earlier diagnosis, use [repair reconciliation](references/repair-reconciliation.md). Report behavior alignment, mechanism alignment, and exact-scenario verification independently; a repair at another layer does not by itself disprove the earlier mechanism.

## Phase 5 — Report the calibrated finding

Use the conclusion contract from the causal-attribution reference. State the supported classification and causal status explicitly, then distinguish established facts from candidates and gaps.

For diagnosis-only work, stop after this report. Recommend the single next discriminating check when proof is incomplete; do not edit code.

## Phase 6 — Repair only when requested

At a seam that exercises the real bug pattern:

1. turn the minimised reproduction into a failing regression test;
2. observe it fail for the reported reason;
3. implement the smallest causal fix;
4. observe the regression test pass;
5. rerun the original, unminimised signal;
6. remove tagged instrumentation and throwaway artifacts.

If no correct test seam exists, report that architectural limitation rather than adding a shallow test that gives false confidence.

## Completion gates

Diagnosis is complete only when the conclusion uses both classification axes, identifies its causal status, ties every established claim to evidence, lists falsified alternatives, records evidence gaps, and names the next discriminating check when any gate is open. A `product-code` scope conclusion additionally requires authoritative supported-contract evidence; internal reproduction without that source leaves scope `unresolved` between `product-code` and `unsupported-capability`.

A fix is complete only when the original signal and regression test pass, temporary instrumentation is removed, and the confirmed mechanism is recorded for future investigators.
