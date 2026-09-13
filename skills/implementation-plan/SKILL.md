---
name: implementation-plan
description: Create concrete implementation or remediation plans when engineering work needs executable RED/GREEN work items, evidence, rollback, and cross-stage contract review. Use for detailed engineering plans or completed Wayfinder decision maps handed to execution; this skill plans only and does not implement or ship code.
---

# Implementation Plan

Produce a plan that a cold implementer can execute without deciding product behavior, contract semantics, evidence standards, or stage scope.

## Workflow

1. Establish the authority chain: explicit user requirements and corrections, accepted decisions, current revision, execution constraints, and required data or visual evidence. Treat older plans as historical evidence unless the user makes them current.
2. Inspect the actual owner functions, callers, consumers, and tests. Record observable current behavior and what already works. A past gap report is not proof that the gap still exists.
3. Inventory every referenced path as `existing`, `proposed`, or `historical`. Resolve existing paths against the current checkout. Add a research prerequisite when a dependent item assumes an unverified library or provider capability.
4. Choose the smallest useful stage structure. A familiar local fix may be one work item; a multi-stage change must expose dependencies and integration boundaries without forcing a fixed stage count.
5. Write the human-readable plan and a structured work-item index using [the work-item contract](references/work-item-contract.md) and [template](templates/work-item.md). Keep focused specifications beside the main plan when a contract or journey needs more room.
6. Run `node scripts/check-readiness.mjs <work-items.json> --root <checkout>` from this skill directory. Resolve every reported structural issue. A clean result means only that the index is structurally checkable.
7. Apply both independent reviews in [readiness-review.md](references/readiness-review.md): a cold-implementer review for missing execution decisions and a cross-stage review for incompatible contracts. Record findings and dispositions without rewriting an unresolved decision as implementation detail.
8. Present the plan, structured index, checker output, review reports, and remaining open decisions for user review. Stop after planning; implementation, evidence acceptance, integration, and shipping require their own authorization and workflow.

## Completion

The planning task is complete when every work item is structurally ready, both reviews have evidence-backed dispositions, and all material decisions are either resolved by an authority that owns them or explicitly block implementation.

Do not claim semantic correctness from the checker, plan approval from reviewer completion, or implementation readiness while a material review issue remains open. A supplied good plan is a specificity reference, not a brittle snapshot or proof that later workflow policy existed when it was written.
