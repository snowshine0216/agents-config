# Repair reconciliation

Use this procedure when a user asks whether a repair, hotfix, or duplicate
ticket agrees with an existing diagnosis. Keep the causal status and candidate
roles from [causal attribution](causal-attribution.md); a fixed state is evidence
to inspect, not a substitute for those gates.

## Bind the comparison

Identify the source of the original claim, the original scenario, and the
repair's actual parent and head. Inspect the parent diff and the behavior it
changes. Treat ticket text and prior RCA wording as reported claims until their
evidence independently supports them.

Record three results independently:

| Result | Values | Question |
|---|---|---|
| `behaviorAlignment` | `addresses`, `partial`, `unrelated`, `unknown` | Does the changed behavior address the reported symptom? |
| `mechanismAlignment` | `supports`, `contradicts`, `compensates`, `unknown` | What does the repair show about the earlier causal explanation? |
| `scenarioVerification` | `verified`, `equivalent-evidence`, `unverified` | Was the original scenario replayed, or is equivalence explicitly evidenced? |

A server normalization can compensate for a demonstrated client or renderer
cause. A patch in a different file or layer is not contradiction by itself.
Conversely, a patch can address the symptom while contradicting the earlier
mechanism. Explain the relationship using the changed behavior and trace, not
repository location.

## Inspect state and coverage

For edit, save, then execute failures, distinguish an omitted field from null,
empty, and present values. Trace the saved payload, generated downstream
command, state changes, and final read source. Prompt state, execution history,
and caches are competing factors when the evidence makes them relevant. They
are not a universal checklist.

A never-executed report is not an equivalent control for an executed instance
merely because both use similar definitions. Likewise, a passing duplicate does
not verify an original variant unless object/data shape, action, flags and
permissions, relevant history, and checks are bound as equivalent. A helper
test verifies only that helper or decision unless the runtime path is exercised.

## Report the comparison

For each result, cite:

- original claim and source identity;
- repair parent/head and parent-diff evidence;
- actual changed behavior;
- original scenario identity and the exact verified scope;
- a remaining discriminating check when a causal or coverage gate is open.

Use `unknown` or `unverified` when deployed identity, runtime path, source, or
scenario evidence is missing. Do not borrow a sibling ticket's closure, invent
equivalence, or expand verification beyond the operations and checks actually
run.
