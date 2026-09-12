# Work-item contract

Create one `implementation-plan/v1` JSON index for the plan. The main plan may be Markdown, but each actionable item appears exactly once in the index and retains the same ID everywhere.

## Plan index

- `schemaVersion`: `implementation-plan/v1`.
- `pathIndex`: one unique entry per referenced path with `{path,status}`. Paths are repository-relative: absolute paths, `..` traversal, and symlinks resolving outside the checkout are invalid. Status is `existing`, `proposed`, or `historical`. Existing paths resolve to files inside the current checkout; proposed paths cannot be cited as current behavior.
- `workItems`: ordered actionable items. Use one item for a trivial familiar fix; split only at independently verifiable or reversible boundaries.

## Work item

Every item defines the following concrete values. Required strings contain non-whitespace text, and required arrays are JSON arrays with at least one valid, nonempty member unless the field explicitly permits an empty list.

- `id`, `stage`, `requirementIds`: stable traceability to current requirements.
- `currentOwner`: exact existing file paths and function names. Directory-only ownership is incomplete.
- `currentBehaviorEvidence`: existing source file, observed behavior, and revision/test/probe provenance. Proposed and historical sources cannot establish current behavior.
- `expectedBehavior`: observable outcome, including failure or unknown behavior where relevant.
- `redTest`: exact test path and discovered name, fixture/input, assertion, concrete expected RED failure, literal `runnerCommand`, and exact `greenExpected` result. `runnerCommand` equals one `verification.commands` member byte-for-byte, and the name equals one `verification.expectedTests` member; keyword overlap or an unrelated umbrella command is not a binding.
- `greenChange`: changed files, functions, callers, and downstream consumers. An API or stored field without a named consumer is incomplete.
- `contract`: contract/schema name; every field's name, stable `semanticIdentity`, human-readable `definition`, and consumers; identity/join rules; states; unknown/conflict behavior; and compatibility/migration policy.
- `verification`: literal runner commands, exact discovered test identities, and evidence artifact paths. Describe data or visual evidence independently from test counts.
- `rollback`: a bounded reversal that retains required source or history.
- `dependencies`: typed edges. Use `{type:"work-item",itemId:"S1.1"}` for another item. Use `{type:"research-prerequisite",id:"RP1",capability:"capability to establish",evidenceRequired:"acceptable local evidence"}` for an unverified capability. IDs are unique, referenced work items exist, and the graph is acyclic.
- `openDecisions`: an array of decision rows with unique trimmed `id`, trimmed `owner`, trimmed `question`, and boolean `material`. Every row is classified; malformed rows and material decisions block implementation until resolved.

## Behavior bindings

For a UI item, bind user action → state transition → request/persistence → rendered assertion. For a data item, bind source → identity/digest → transform → consumer. For migrations, define old/new reads, mixed-version behavior, failure state, rollback, and retained history.

Library and provider assumptions need locally established evidence or a preceding research item. Do not guess a capability into a schema.

## Coverage and paths

The structured checker catches missing fields, unresolved/non-file current owners, role/status conflicts, duplicate IDs/paths, invalid dependency graphs, unnamed tests, unconsumed fields, and explicit same-schema field identity contradictions. Different definitions under the same semantic identity are sent to semantic review rather than treated as a proven contradiction. The checker does not decide whether prose is true or whether tests prove the requirement. The independent reviews own those judgments.
