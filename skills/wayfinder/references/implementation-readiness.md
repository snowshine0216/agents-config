# Engineering implementation handoff

Use this handoff only when the Wayfinder destination feeds engineering implementation. Resolving the map establishes decisions; it does not establish code ownership, executable tests, integration readiness, or evidence acceptance.

## Acceptance packet

Create one packet linking the authoritative requirements, accepted decisions, and user corrections to:

- prototype behaviors and production journeys;
- stage ownership and integration target;
- data, visual, and operational evidence gates;
- forbidden substitutions and explicit non-goals;
- unresolved decisions and the authority that owns each.

Keep these statuses separate: **map resolved**, **implementation plan approved**, **code merged**, **live evidence captured**, and **user accepted**. State only statuses supported by exact issue, revision, merge, or evidence references.

Invoke `implementation-plan` with the acceptance packet, current checkout/revision, actual owner code and tests, execution constraints, and any user-supplied good-plan reference. That skill produces numbered RED/GREEN work items plus cold-implementer and cross-stage review. Stop after the planning handoff; engineering execution begins through its separately approved workflow.
