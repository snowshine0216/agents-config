# Step 0 — Resolve context

Work out five things before touching anything: the persistent checkout root, the integration
branch, the stage sub-branch, the plan doc, and the current stage number. Resolve them with
commands, never by pattern-matching a path.

## Checkout root

```bash
git rev-parse --show-toplevel
```

This is the root for everything below — handoffs, evidence artifacts, and plan lookup. Reuse
this same persistent project checkout for stage and integration branch switches; do not require
or create a separate worktree.

Before branch or index operations, inspect repository status and active tasks. If unowned or
foreign changes are present, or concurrent ownership is unknown, stop before switching branches.
Serialize writers, index changes, and branch changes that overlap. Names do not imply ownership.

## Branches

```bash
git branch --show-current
```

If the current branch matches `<something>-s<N>`, that is the **stage sub-branch** and
`<something>` is the **integration branch**. Otherwise the user is sitting on the integration
branch itself — find the stage branch from the open PR:

```bash
gh pr list --state open --json number,headRefName,baseRefName
```

The stage PR is the open PR whose `baseRefName` is the integration branch. If more than one
matches, ask which stage is being closed — do not guess.

## Plan doc and current stage

In priority order:

1. **Argument** — if the user passed a path (`/stage-done docs/plans/foo.md`), use it.
2. **Newest handoff** — `ls -t docs/handoffs/*.md | head -1`, then read its `## Stage status`
   section, which names the plan path and the stage just completed. The next stage is that
   number + 1. This is the normal path from stage 2 onward.
3. **Newest plan** — `ls -t docs/**/plans/*.md docs/plans/*.md 2>/dev/null | head -1`. Only
   trustworthy when exactly one plan has a `## Stages` section.

Then read the plan and locate the `### Stage <N>` block for the stage being closed. Confirm it
has a **Milestone**, a **Verification — automated** table, a **Verification — eyeball** table,
and a **Coverage map**.

### If the plan has no stage blocks

Stop. This skill has nothing to run. Tell the user the plan has no `### Stage <N>` structure,
show them `~/.agents/templates/plan-template.md`, and offer to add stage blocks to the existing
plan. **Do not invent milestones or checks** — a stage gate whose criteria the agent made up
proves nothing.

### If the coverage map has an unproven claim

A row in the coverage map with an empty "Proven by" cell means the plan shipped a claim nobody
wrote a check for. Surface it now, before running anything:

> Stage 2's milestone claims "<claim>" but the coverage map has no check for it. Closing this
> stage will not prove that claim.

Then continue — this is a warning, not a stop. It goes into the step 3 confirmation and into the
handoff's `## Awaiting human confirmation` section so it doesn't evaporate.

## The PR

```bash
gh pr view <stage-branch> --json number,url,state,baseRefName
```

- No PR → invoke `/ship` to create one, then re-run this lookup. Not a stop condition.
- PR already `MERGED` → the stage was closed already. Skip to step 6 (handoff refresh) so the
  transition still completes; say plainly that the merge was already done.

## Record what you resolved

Before moving to step 1, state the resolved context in one compact block so the user can catch a
wrong guess early:

```
Root:        /Users/x/Documents/Repository/thing
Integration: feat/thing          (same checkout)
Stage:       feat/thing-s2  →  PR #47  →  feat/thing
Plan:        docs/plans/2026-07-31-thing.md  §Stage 2
Milestone:   "Job list paginates at 50/page with working next/prev"
Checks:      3 automated, 2 eyeball
```
