# Sequence Diagram

Use the `architecture-diagram` skill to render a sequence diagram derived from the real code path.

## Required Input

- Before inspecting code, require the user to provide one concrete API endpoint or function.
- If they have not provided one, ask for it and do not infer a flow from a vague feature name.

## Discovery

- Grep the real code to locate the supplied API endpoint or function.
- Trace the actual execution path from the controller or other entrypoint through the relevant service and data-access layers to the database when that path exists.
- Follow concrete calls in code; do not invent steps from documentation or naming alone.
- Extract the **critical path** separately from the raw call path: identify the smallest set of checkpoints that must hold for the request to succeed.
- While tracing, look for code-backed semantic checkpoints such as:
  - entry guards and validation annotations
  - transaction boundaries and framework-managed lifecycle guarantees
  - precondition checks, uniqueness checks, authorization checks, or other business invariants
  - state-changing writes and any read-before-write ordering that matters
  - generated values or framework side effects that later steps depend on
  - entity/DTO transformations before the response leaves the boundary
  - meaningful failure paths and how they become responses

## Diagram Requirements

- Order interactions top-to-bottom by execution time.
- Label every step with the exact class or function that performs it.
- Make the controller/entrypoint, service calls, data-access calls, and database interaction visually distinct.
- If the real path branches, loops, or exits early, show the meaningful behavior rather than flattening it into a fictional linear path.
- Distinguish **observed calls** from **derived framework semantics**. For example, an explicit method invocation can be shown as a normal message, while behavior inferred from annotations or mapper configuration should be labeled as a framework boundary or note rather than a fictional function call.
- Show the critical path, not only the chronological path:
  - place semantic checkpoints next to the step they constrain
  - show the first point where invalid input or conflicting state exits the flow
  - show the commit point when a transaction boundary materially explains when the write becomes durable
  - show generated identifiers or write-back behavior when later output depends on them
- Add a compact **Critical path** panel for non-trivial flows. Summarize the important checkpoints in 3–6 numbered bullets so a reader can understand the control logic without re-reading every arrow.
- If the supplied endpoint or function name does not match the implementation, call out the concrete implementation that was actually traced instead of silently inventing the requested path.

## Before Finalizing

- Verify each message in the sequence diagram maps back to real code.
- Verify each class or function label matches the implementation exactly.
- Verify the diagram reaches the database only when the traced path actually does.
- Verify every semantic checkpoint in the critical path panel is backed by concrete code, configuration, or framework metadata visible in the repository.
- Verify the diagram explains **why the happy path succeeds** and **where the meaningful failure path exits**, not merely which methods call which methods.
