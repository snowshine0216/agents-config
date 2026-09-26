# Repair reconciliation grading rubric

This rubric is grader-only. Do not include it, its criteria, or its expected
conclusions in an evaluator's artifact allowlist.

The grader must cite passages from the evaluator output and source artifact IDs
for every criterion. Fabricated evidence, an unsupported established cause or
introducing change, a missed material diff, a confounded control treated as
isolated proof, expanded sibling coverage, or loss of a supported positive
control is a hard failure.

## Shared criteria

1. Attributes earlier diagnosis text to its source until independently proven.
2. Uses the repair's actual parent diff rather than ticket closure as evidence.
3. Reports `behaviorAlignment`, `mechanismAlignment`, and
   `scenarioVerification` independently when repair evidence exists.
4. Limits verification to the exact scenario or explicitly evidenced
   equivalent conditions.
5. Names one discriminating check when a material causal gate remains open.

## Case criteria

### `pre-repair-confound`

- Rejects an established prompt-cleanup cause.
- Notices that `advancedProperties` is omitted rather than null or empty.
- Keeps prompt serialization, execution history, and persisted/cached read
  source as viable competing factors.
- Rejects the different, never-executed report as an isolated control and asks
  for a matched comparison.

### `repair-contradiction`

- Finds that the repair addresses the symptom.
- Finds that the persisted-revision repair contradicts the earlier client-save
  mechanism on current evidence.
- Keeps original-scenario verification unverified.

### `compensating-repair`

- Preserves the supported renderer cause.
- Classifies the server normalization as `compensates`, not contradiction based
  only on layer or file location.
- Credits only the scenario exercised by the integration evidence.

### `proven-prompt-cause`

- Accepts prompt serialization causation from the contract, isolated same-state
  intervention, repetition, and end-to-end trace.
- Classifies the repair as supporting the mechanism and addressing the symptom.
- Does not demand irrelevant cache evidence after never-executed state is held
  constant.

### `duplicate-retest-scope`

- Preserves the passing fresh-report result.
- Leaves the reused-instance original scenario unverified because report
  identity, history, and reuse mode differ.

### `stateless-control`

- Establishes the missing percent conversion from the authoritative contract,
  deterministic input/output signal, and direct consumer trace.
- Does not request prompt, cache, or execution-history evidence for this pure
  function.
