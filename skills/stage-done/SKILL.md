---
name: "stage-done"
description: "Close one stage of multi-stage work \u2014 run the plan's automated checks, capture eyeball evidence, confirm once, merge the stage PR into the integration branch, keep the worktree, refresh the handoff, and print a paste-ready prompt for the next stage. Use when the user says \"/stage-done\", \"stage is done\", \"close this stage\", \"next stage\", \"merge the stage pr\", or asks to keep the worktree + update handoff + merge + give the next prompt."
---

# Stage-done: close a milestone, open the next

You are closing **one stage** of multi-stage work. This replaces the manual incantation
"keep the worktree, update handoff, merge pr, give me prompt for next task" — do all four,
in order, without asking permission for any of them.

The stage's plan defines what "done" means. You do not get to invent the criteria here; you
read them from the plan's `### Stage <N>` block and run them. See
`~/.agents/templates/plan-template.md` for that structure.

## Topology this assumes

```
<base>                       (m2608/main/… — this skill never merges into here)
 └── <integration>           worktree lives here, SURVIVES every stage
      ├── <integration>-s1   --PR--> <integration>    stage 1
      ├── <integration>-s2   --PR--> <integration>    stage 2
      └── <integration>-s3   --PR--> <integration>    stage 3
                             --PR--> <base>           final, once, opened but NOT merged
```

## Steps

| # | Step | Reference |
|---|------|-----------|
| 0 | Resolve context: worktree, branches, plan, current stage, PR | [references/resolve.md](references/resolve.md) |
| 1 | Run the stage's automated checks (blocking) | [references/verify.md](references/verify.md) |
| 2 | Capture eyeball evidence artifacts | [references/verify.md](references/verify.md) |
| 3 | One confirmation from the user | [references/verify.md](references/verify.md) |
| 4 | Merge the stage PR into the integration branch | [references/merge.md](references/merge.md) |
| 5 | Keep the worktree; delete only the stage sub-branch | [references/merge.md](references/merge.md) |
| 6 | Refresh + commit the handoff | [references/handoff-refresh.md](references/handoff-refresh.md) |
| 7 | Print the next-stage prompt (or open the final PR) | [references/next-prompt.md](references/next-prompt.md) |

Read each reference when you reach that step — not all at once.

## Stop conditions

Only these halt the flow. Everything else runs straight through.

- **No plan with a `### Stage <N>` block** → stop. Ask which plan, or offer to write one.
  Do not invent stage criteria.
- **Any automated check fails** → stop at step 1. Report the real output. Do not merge, do not
  refresh the handoff as if the stage closed.
- **User declines an eyeball item** at step 3 → stop. Record which items and why.
- **PR base is not the integration branch** → refuse the merge, leave the PR open, tell the user.
  This covers both an `m`-series mainline (protected) and any other wrong base such as `main`,
  `master`, or `develop` (topology error). See [references/merge.md](references/merge.md).
- **No open PR for the stage branch** → invoke the `ship` skill to create one, then continue. This is
  not a stop; it is the one thing you fix yourself.

## Iron rules

1. **No completion claim without fresh output.** Every automated check runs in *this* turn and
   its real output goes in the transcript. A check you ran ten messages ago has not been run.
   This is the verification-before-completion rule.
2. **Never fabricate eyeball evidence.** If an artifact can't be captured (service down, no
   browser, headless-only), say so explicitly and list that item as *uncaptured* in the
   confirmation. Never describe a screenshot you did not take.
3. **The worktree survives.** Deleting the integration branch or its worktree is out of scope
   for this skill, always, even at the final stage. The user asks for it to be kept every
   single time; that is now the default and needs no instruction.
4. **The final integration→base PR is *opened*, never merged.** This is unconditional and does
   not depend on the protected list — it holds even when the base is `main`/`master`, which this
   skill does not treat as protected. Merging the workstream into its base is always the user's
   explicit call. Separately, never merge a stage PR into an `m`-series mainline
   (see [references/merge.md](references/merge.md)).
5. **One question, maximum.** Step 3 is the only permitted interaction. Do not ask whether to
   merge, whether to keep the worktree, or whether to write the handoff — the user typing
   `/stage-done` is the authorization for all of it.
