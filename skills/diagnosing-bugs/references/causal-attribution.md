# Causal attribution

Use this reference when deciding product scope, regression history, root cause, or the role of a candidate change. Keep the axes independent: where a problem lives does not say whether it used to work.

## Classification axes

Record both values even when one is unresolved.

### `scopeDomain`

- `product-code`: supported behavior fails because of product implementation or product-owned data flow.
- `upgrade-migration`: metadata transformation, migration, compatibility, or upgrade processing is load-bearing.
- `environment-config`: deployment, customer configuration, infrastructure, permissions, integration, or environment state is load-bearing.
- `unsupported-capability`: the requested behavior has no supported contract; treat it as a capability gap rather than a defect unless contrary evidence appears.
- `unresolved`: current evidence does not discriminate these domains.

A healthy equivalent internal reproduction can rule out a customer-only environment explanation. It does not by itself distinguish `product-code` from `unsupported-capability`, and it does not prove a regression. Until authoritative supported-contract evidence establishes that the requested behavior is supported, use `unresolved` for scope and retain both product-code defect and capability gap as candidates. Failure only in a customer environment can suggest `environment-config`, but still requires a discriminating comparison.

When supported scope signals contradict and no discriminating evidence resolves them, use `unresolved`. Do not select a domain by confidence wording or majority vote.

### `changeStatus`

- `proven-regression`: an equivalent known-good state and first-bad state are demonstrated with exact build/deployment identity.
- `suspected-regression`: history suggests a prior-good state, but equivalence, boundary, or lineage evidence is incomplete.
- `no-regression-evidence`: the issue may be real, but no credible equivalent prior-good state has been shown.
- `unresolved`: available history cannot determine regression status.

An upgrade is a time boundary, not proof. A current in-house failure is scope evidence, not historical evidence.

## Evidence ledger

Keep four categories distinct:

1. **Observed facts:** directly reproduced, measured, or read from a primary artifact.
2. **Expected-contract source:** authoritative specification or supported documentation, an acceptance test tied to a requirement, a supported API/schema contract, or a confirmed product requirement.
3. **Inferences:** explanations derived from facts, with the reasoning stated.
4. **Unknowns:** facts still needed to discriminate viable explanations.

Confidence language never substitutes for a missing proof gate.

Current code, blame, user recollection, and a prior observed output are discovery or historical evidence; none alone establishes an authoritative supported contract. Prior output may help establish a good/bad boundary after equivalence is proven.

Placeholder values—including `unknown`, `TBD`, `N/A`, blanks, and unverified assertions—record evidence gaps. They never satisfy a proof gate.

## Regression equivalence gate

Before using `proven-regression`, compare known-good and first-bad states across:

| Dimension | Known good | First bad |
|---|---|---|
| Exact build/commit and deployment | | |
| User action and entry point | | |
| Object/template/data shape | | |
| Relevant flags, settings, permissions, and migration state | | |
| Expected success criterion | | |
| Captured observation | | |

Every load-bearing dimension must match or have a demonstrated causal relationship to the change. A different object type or leaf-column type is a useful control, not an equivalent release comparison.

## Causal-status gate

Use one status:

- `established`: a supported hypothesis wins a discriminating test, viable alternatives are falsified, the expected contract is sourced, and the mechanism reaches the persistence/output consumer that creates the symptom.
- `proximal-mechanism`: the immediate guard, branch, exception, or state transition is demonstrated, but its upstream cause or downstream consumer effect is incomplete.
- `unproven`: one or more viable candidate causes fit some evidence but have not beaten their alternatives.
- `unresolved`: the available evidence cannot yet discriminate a cause.

Do not collapse correlation, temporal adjacency, or code ownership into causation. When the gate is incomplete, list the gap and the next test whose possible outcomes separate the candidates.

## Candidate-change roles

Label every relevant PR or commit by its demonstrated role:

- `introducing`: created the failing behavior and passes every introducing-change gate below.
- `exposing-enabling`: made a dormant defect observable, for example through a flag, rollout, caller, or deployment change.
- `guard-enforcement`: added or tightened a rule that blocks a state; it may be only the proximal mechanism.
- `incomplete-fix`: attempted a repair but left the reported path failing.
- `repair`: removes the symptom or cause after it already existed.
- `related`: touches the area but has no demonstrated causal role.
- `unproven`: plausible candidate with insufficient evidence for a stronger role.

Linked, blamed, or frequently mentioned changes begin as `unproven` candidates.

When the task compares an existing diagnosis with a later repair, retain these role labels and apply the separate [repair-reconciliation procedure](repair-reconciliation.md). Whether a patch removes the symptom, supports the proposed mechanism, and verifies the original scenario are independent findings.

## Introducing-change gate

Call a change `introducing` only when all of these are supported:

1. **Good/bad boundary:** the equivalent scenario is known good before the change and bad after it.
2. **Temporal window:** the change falls between the last-good and first-bad states.
3. **Parent diff:** its diff against the actual parent introduces the relevant semantic behavior; inspect merge parents when applicable.
4. **Deployment lineage:** the exact change reached the failing deployment and was absent from the known-good deployment.
5. **Mechanism and consumer trace:** the changed behavior propagates end-to-end to the observed symptom.
6. **Counterfactual or differential evidence:** revert, bisect, feature toggle, old/new run, or an equivalent controlled comparison changes the verdict as predicted.

If any gate is open, report the candidate’s supported role and gap. Do not promote a repair, exposure, guard, or ticket-linked PR to introducing cause.

## Conclusion contract

End diagnosis with this compact structure:

- **Scope (`scopeDomain`):** value, evidence, and uncertainty.
- **Change status (`changeStatus`):** value and good/bad boundary evidence.
- **Causal status:** `established`, `proximal-mechanism`, `unproven`, or `unresolved`.
- **Established facts:** observations and expected-contract sources only.
- **Candidate changes and roles:** identifiers, role labels, and gate evidence.
- **Falsified alternatives:** hypothesis, discriminating observation, and why it lost.
- **Evidence gaps:** every open proof gate that limits the conclusion.
- **Next discriminating check:** one concrete check and how each possible result changes the conclusion.

For a repair review, append the three repair-reconciliation results and their source identities. Do not replace the causal status or candidate-change role with a ticket's fixed state.

Use “root cause” only for `established`, “introducing PR” only for a change that passes the introducing-change gate, and “regression” without qualification only for `proven-regression`.
