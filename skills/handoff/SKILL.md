---
name: handoff
description: Write or refresh one explicit tracked workstream handoff so a fresh session resumes from verified status, evidence, integration state, and milestone rather than inferred recency.
---

# Handoff

Write a cold-start record in the repository where the work happened. A handoff records observed state; it does not approve evidence, claim a merge, or advance a stage.

## Resolve the destination

Resolve the working repository with:

```bash
git -C "<working directory>" rev-parse --show-toplevel
```

Use **one explicit workstream handoff path** under `<root>/docs/handoffs/`. On the first session, choose `docs/handoffs/<date>-<stable-purpose>.md` and record that same path inside the document and plan. Every refresh receives that exact path from the user, active plan, or prior handoff. If it is absent, request it; do not select a document by modification time or scan for a likely match.

The stable purpose identifies the workstream, not the stage, so stage transitions refresh one history. Create the directory when absent and preserve unrelated handoffs.

## Resolve the installed template

Use the template at `../../templates/handoff-template.md`, resolved relative to this installed `SKILL.md`. This relative lookup travels with the personal-skills package and does not assume a particular home directory. If the installed template cannot be resolved, report the missing path instead of substituting an older copy.

## Record truthful state

Record two distinctly named fields:

- **Machine transition state**: the observed workflow value, such as `active`, `accepted`, `merged`, `transition-repair`, or terminal `handoff-committed`.
- **Human handoff Status**: `open`, `closed`, or `transition-repair`; use `closed` only after the exact transition receipt is committed and reachable.

`transition-repair` may describe both fields while remaining distinctly named. Record what happened without treating the next stage as active. Never use human `closed` as a machine transition value.

Record the plan and packet revision, active/closed stage, work-item IDs, requirements, integration branch, kept worktree, and protected foreign work. Copy the **next milestone verbatim** from its approved plan; use `not-applicable` when there is no approved next milestone.

Evidence receipts name the artifact path, SHA-256, producing command or review, result, and acceptance reference. A merge receipt names source branch, target branch, PR/ref, and merge SHA verified from Git. Use `none` or `not-yet-merged` when evidence is absent; a local commit or reviewer result is not a merge.

## Preserve resumability

Record goal, branch/PR, environment, verified work, ordered remaining work, deviations, pending human confirmation, transition repair, gotchas, and one literal next command. Checked items require evidence captured in the current record.

Write or refresh only the explicit path, then report it to the caller. Staging and committing are owned by the active implementation or stage-closure workflow; do not imply either happened until their exact refs are recorded. For staged closure, bind the dispatch root-session identity/assurance and exact handoff/transition-receipt paths.
