<!-- Plan structure for the plan gate (CLAUDE.md SOP step 2). Sections marked (required) must appear. -->

# Plan: <title>

## Context (required)
<!-- What exists today, grounded in file:line references. What triggered this work. -->

## Decisions likely to change (required)
<!-- The blog-post insight: document the decisions MOST LIKELY to change — data models,
     interfaces, UX flows, file locations. For each: the choice made, the alternative
     rejected, and the cost of reversing later. These are what the reviewer should
     actually scrutinize. -->
| Decision | Chosen | Alternative | Reversal cost |
|---|---|---|---|

## Assumptions & open questions (required)
<!-- Anything assumed about the user's intent, depth bar, conventions, or environment.
     Open questions block implementation until answered. -->

## Out of scope (required)
<!-- What this deliberately does not do. -->

---

<!-- ======================= SINGLE-STAGE WORK ends here ======================= -->
<!-- Use `## Steps` + `## Verification` below and delete the Stages section.
     Multi-stage work deletes `## Steps`/`## Verification` and uses `## Stages` instead. -->

## Steps
<!-- Files touched, ordered steps. -->

## Verification (required)
<!-- Same two-table shape as a stage's verification, below. Automated checks are blocking;
     eyeball checks are the ones only a human can settle. No "should work". -->

### Automated checks (blocking)
<!-- Runs unattended. Every row must pass or the stage cannot close. The command must be
     literally runnable — no placeholders, no "run the tests". The pass criterion must be
     checkable without judgement: an exit code, a count, a status code, a string present. -->

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | <what it proves> | `<exact command>` | <exit 0 / 0 failures / HTTP 200 / matches X> |

### Eyeball checks (human, evidence pre-captured)
<!-- The things a command cannot settle: does it *look* right, read right, feel right.
     `/stage-done` captures each Evidence artifact before asking you, so you confirm from
     the artifact rather than going and driving the app yourself.
     "How to get there" must be reproducible by someone with no context — a URL, a CLI
     invocation, a file path. "What good looks like" must be specific enough to fail:
     "no overlap, labels legible at 1280px" not "looks fine". -->

| # | What to look at | How to get there | What "good" looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | <the thing> | <URL / command / file> | <specific, falsifiable> | <path the skill writes> |

---

<!-- ======================= MULTI-STAGE WORK ======================= -->

## Stages (required for multi-stage work)

**Integration branch:** `<branch>` — the long-lived ref. Use the same persistent project checkout
for planning, implementation, reviews, stages, and subagents. Sequentially switch stage and integration branches, creating
non-protected stage sub-branches `<branch>-s1`, `<branch>-s2`, … . Each is PR'd into the integration branch and closed with
`/stage-done`; the integration branch PRs to the base branch once, at the end. An additional
persistent worktree requires explicit owner instruction. A temporary verification worktree is
only for an existing verified runner and records its path, owner, lifetime, and pre/post
`git worktree list` inventory on both success and failure, reporting leftovers.
Only one named writer lease may exist per checkout; the parent/orchestrator grants it and waits
for release before another writing agent. Parallel agents in the same checkout are read-only.
Unknown ownership stops writes, index, and branch operations; never steal an existing or stale
lease. Use one canonical repo-wide lease directory,
`$(git rev-parse --git-common-dir)/qa-writer-lease`; one writing checkout per repo is permitted
and verification worktrees are read-only. Use this standalone, fail-closed acquisition block
before writes, index work, or branch operations:

```bash
set -euo pipefail
writer_owner='<owner>'
writer_task='<task>'
writer_checkout=$(git rev-parse --show-toplevel)
writer_git_common_dir=$(git rev-parse --git-common-dir)
writer_lease_dir="$writer_git_common_dir/qa-writer-lease"
writer_lease_created=0
writer_cleanup_acquisition() {
  writer_status=$?
  trap - EXIT
  if [ "$writer_lease_created" -eq 1 ]; then
    rm -f "$writer_lease_dir/owner" "$writer_lease_dir/task" "$writer_lease_dir/checkout" || :
    rmdir "$writer_lease_dir" || :
  fi
  exit "$writer_status"
}
if ! mkdir "$writer_lease_dir"; then
  echo 'writer lease exists or ownership is unknown; stop' >&2
  exit 1
fi
writer_lease_created=1
trap 'writer_cleanup_acquisition' EXIT
printf '%s\n' "$writer_owner" > "$writer_lease_dir/owner"
printf '%s\n' "$writer_task" > "$writer_lease_dir/task"
printf '%s\n' "$writer_checkout" > "$writer_lease_dir/checkout"
writer_lease_created=0
trap - EXIT
```

The lease records owner, task, and checkout identity. Existing, unknown, or stale ownership
stops work. After index/branch work, release only its own lease in this standalone, fail-closed
block after verifying the recorded owner, task, and checkout identity:

```bash
set -euo pipefail
writer_owner='<owner>'
writer_task='<task>'
writer_checkout=$(git rev-parse --show-toplevel)
writer_git_common_dir=$(git rev-parse --git-common-dir)
writer_lease_dir="$writer_git_common_dir/qa-writer-lease"
test "$(cat "$writer_lease_dir/owner")" = "$writer_owner"
test "$(cat "$writer_lease_dir/task")" = "$writer_task"
test "$(cat "$writer_lease_dir/checkout")" = "$writer_checkout"
rm "$writer_lease_dir/owner" "$writer_lease_dir/task" "$writer_lease_dir/checkout"
rmdir "$writer_lease_dir"
```

Never release another writer's lease.

### Stage <N> — <name>

**Milestone:** <one observable sentence. What is *true* when this stage is done — a state a
third party could check, not an activity you performed. "Job list paginates at 50/page with
working next/prev" not "implemented pagination".>

**Branch:** `<integration>-s<N>`

**Files touched:** <paths>

**Verification — automated (blocking)**
<!-- Runs unattended. Every row must pass or the stage cannot close. The command must be
     literally runnable — no placeholders, no "run the tests". The pass criterion must be
     checkable without judgement: an exit code, a count, a status code, a string present. -->

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | <what it proves> | `<exact command>` | <exit 0 / 0 failures / HTTP 200 / matches X> |

**Verification — eyeball (human, evidence pre-captured)**
<!-- The things a command cannot settle: does it *look* right, read right, feel right.
     `/stage-done` captures each Evidence artifact before asking you, so you confirm from
     the artifact rather than going and driving the app yourself.
     "How to get there" must be reproducible by someone with no context — a URL, a CLI
     invocation, a file path. "What good looks like" must be specific enough to fail:
     "no overlap, labels legible at 1280px" not "looks fine". -->

| # | What to look at | How to get there | What "good" looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | <the thing> | <URL / command / file> | <specific, falsifiable> | <path the skill writes> |

**Coverage map**
<!-- THE comprehensiveness check. Split the Milestone into its separate claims, one row each,
     and name the A#/E# rows that prove each. A claim with no row is an untested claim —
     either add a check or cut the claim from the milestone. A stage whose map has an empty
     right-hand cell is not ready to implement. -->

| Milestone claim | Proven by |
|---|---|
| <claim 1> | A1, E1 |
| <claim 2> | A2 |

<!-- RULES enforced at the plan gate and re-checked by /stage-done:
     1. Every stage has >= 1 automated row, or an explicit line: "Automated: none — <why>".
     2. Every stage has >= 1 eyeball row, or an explicit line: "Eyeball: none — <why>".
        (Pure-refactor and library-internal stages legitimately have none. Say so out loud;
        silence reads as an oversight.)
     3. Every Milestone claim appears in the coverage map with at least one A#/E# reference.
     4. Automated rows never depend on a human ("check that it looks right" is an E row).
        Eyeball rows never restate something a command already proves (that's an A row).
-->
