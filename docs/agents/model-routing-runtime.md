# Runtime compatibility notes

This supplements the approved model-routing policy without expanding scope, checkout ownership, or release authority.

## Assigned scope in a long-lived coordinator

Fresh task threads are audited in full. A long-lived coordinator can bind to an already registered, active, approved existing-checkout adoption:

```json
{
  "coordinator": {
    "thread_id": "actual-native-uuid",
    "rollout": "/absolute/native/session.jsonl",
    "owned_run": {
      "checkout": "/absolute/registered/checkout",
      "owner": "actual-registered-owner",
      "run_id": "actual-existing-run-id"
    }
  }
}
```

The observer derives the assignment boundary from the existing ownership registry's immutable adoption creation time and validates its owner, checkout, active state, and approval provenance. It retains earlier configurations as historical evidence, includes any context still in force at adoption, and checks every later context. This reads an existing record; it grants no adoption, transfer, or write authority. Arbitrary timestamps and turn selections cannot narrow completion evidence.

## Worker checkout selection

Codex 0.162 native spawn exposes configured roles but no checkout parameter. The disposable backlog rehearsal used configured read-only bootstrap workers followed by supported `codex -C OWNED_CHECKOUT exec fork CHILD_UUID` with explicit registry model/effort. Worker turns then recorded their owned checkout. The fork headers omitted agent_role, so receipts retain bootstrap provenance and verify actual model/effort rather than invent a native role label. Every write still uses the existing registered ownership/Git route.

## Failure and inline work

A replaced failed attempt remains superseded with failure evidence. Native terminal error or abort records can prove an attempt failed before an observable model turn; such a receipt reports configuration as unobserved, never successful implementation. A crash lacking any source-backed terminal record remains unverified until reconciled with native termination evidence.

For direct implement, the primary agent's inline work is not a spawned child. It can reach its committed candidate and verify reviews before the enclosing chat turn ends; the child concurrency audit excludes that same-thread implementation only when its returned commit equals the candidate. Its complete model observations, checkout, commit-object evidence, acceptance checks, and independent review requirements still apply.

A native terminal failure is current until a genuinely different later turn context proves resumption in both event order and timestamp order. The failed turn must match a preceding native context and the resumed ID must be new. Missing IDs/timestamps, unknown failed turns, repeated/reused turn contexts, or contradictory ordering never clear a failure. All terminal failure type/turn/time metadata remains under `source.terminal_failures`, alongside the full source hash and complete assigned model observations. A resumed inline coordinator can have no current failure and still be active (`finished_at: null`); ordinary workers and reviewers still need native completion intervals. A later current-turn error continues to block completion.

Successful terminals from other turns never clear a failure or supply the active turn's completion interval. After an error, successful recovery completion needs the resumed context's own terminal ID and a compatible native event/timestamp order. Legacy thread-level completions without turn IDs remain supported only when no terminal error history requires recovery proof.

## Evidence limits

Model observations describe native resolved configuration, not billing telemetry. Git ancestry verifies integrated worker objects; documented mappings require exact tree equality after isolated replay of the worker change onto the integration parent. Review bases and candidates must agree. Local files and raw spawns remain outside a security boundary; audit results are workflow evidence, not protection against a malicious local actor.
