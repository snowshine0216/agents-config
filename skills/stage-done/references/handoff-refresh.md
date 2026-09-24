# Step 6 — Refresh and commit the handoff

The handoff is what makes the next-stage prompt work from a cold session. Write it before
printing that prompt, never after.

## Delegate the contract

Follow the installed `handoff` skill for path resolution, naming, and section structure.
Do not re-derive them here. In short: `<checkout root>/docs/handoffs/<YYYY-MM-DD>-<purpose>.md`,
where `<purpose>` is the workstream slug — stable across all stages of one workstream, so the
stages accumulate into one readable history rather than a pile of near-duplicates.

If a handoff for the same date+purpose exists, **overwrite it in place**.

The legacy `kept worktree` label contains the same persistent checkout path. Never create a
worktree to satisfy that field.

## What this stage contributes

Beyond the standard sections, a stage-mode handoff carries two things
(both in `~/.agents/templates/handoff-template.md`):

### `## Stage status`

```markdown
## Stage status
- Plan: `docs/plans/2026-07-31-thing.md`
- Just closed: **Stage 2 — pagination** (PR #47, squashed into `feat/thing` as `a1b2c3d`)
- Next: **Stage 3 — filtering**
  - Milestone: "Job list filters by status and owner, combinable, URL-persisted"
- Remaining after that: Stage 4 — export
- Integration branch: `feat/thing` (same checkout: /Users/x/Documents/Repository/thing)
```

The next stage's **Milestone must be copied verbatim** from the plan. This is the line the next
session works against; paraphrasing it is how scope drifts between stages.

### `## Awaiting human confirmation`

Anything from step 3 that did not get a clean yes:

```markdown
## Awaiting human confirmation
- E2 "Error toast readable on dark bg" — evidence uncaptured: staging was down at 14:20.
  Re-check at http://localhost:3000/jobs with a forced error.
- Coverage gap: Stage 2 milestone claims "handles 10k rows"; no A/E row proves it.
```

Empty is fine — write `- none` rather than dropping the section, so its absence never reads as
an oversight.

## Fill the standard sections from real evidence

- **Done** — the stage's A-rows with their *actual* output (`npm test` → 42 passing), the merge
  commit SHA, the confirmed E-rows with their artifact paths. Only what you verified this turn.
- **Remaining** — the subsequent stages from the plan, in order, most imminent first.
- **Deviations** — where the stage's implementation diverged from its plan block, and why.
- **Gotchas** — anything that bit you during this stage: flaky check, ordering dependency, a
  service that needs manual start.
- **Next command to run** — the literal first command for the next stage.

## Commit it

```bash
git add docs/handoffs/
git commit -m "docs: handoff after stage <N> — <stage name>"
git push
```

On the **integration branch**, immediately — not batched with anything else. A session that dies
between the merge and the handoff commit loses the stage transition. Include the evidence
artifacts if they live under `docs/handoffs/evidence/`.
