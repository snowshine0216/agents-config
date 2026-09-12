# Readiness reviews

Run these reviews after the structural checker and before user plan review. They are independent of the plan author and of each other. Give each reviewer the plan/index, current requirements and corrections, accepted decisions, current revision, and only the source evidence needed to inspect the claim.

## Cold-implementer review

Ask a cold implementer to trace every work item as if implementation starts now. For each item, verify that exact owners and current behavior are evidenced; RED input/result and GREEN functions/callers/consumers are executable; failure, evidence, dependency, and rollback boundaries are decided; and no material product or data choice has been delegated to the implementer.

Return every missing decision. Do not fill it by guessing.

## Cross-stage contract review

Ask a separate reviewer to compare all stages and focused specifications. Reconcile DTO field names, semantic identities and definitions; identity and digest domains; source authority; states and unknown/conflict behavior; consumers; test discovery; migration/compatibility; rollback; and integration order. Treat checker-reported definition paraphrases as review prompts, not automatic conflicts. Follow each produced field or artifact into at least one named consumer and each named test into its real runner discovery.

Return conflicts even when each individual item is structurally complete.

## Finding contract

Each reviewer returns:

- `issueId` and review type;
- affected work-item IDs;
- concrete unresolved decision or contradiction;
- source/code evidence;
- materiality and the authority that must decide;
- disposition: `resolved`, `open-material`, or `non-material`;
- resolution evidence when resolved.

The parent reconciles findings with the authoritative requirements. An `open-material` finding keeps the affected item out of implementation. Reviewer silence, checker success, or the presence of every heading is not approval.

When comparing a supplied legacy good plan, evaluate its concrete ownership, tests, consumers, contracts, verification, and rollback. Do not reject it merely because a fresh-session or stage-closure policy was introduced later.
