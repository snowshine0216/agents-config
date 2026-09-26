# Step 7 — Hand off the next stage

Two cases: there is a next stage, or that was the last one.

---

## Case A — there is a next stage

Print a paste-ready prompt and **stop the turn**. Do not begin the next stage.

The test this prompt has to pass: the user will `/clear` (or open a fresh session tomorrow) and
paste it as their *first* message. Everything the next session needs must be in the block or
reachable from a path inside it. Nothing may depend on this conversation.

Format it as a fenced block so it copies cleanly:

````markdown
Stage 2 — pagination — closed. PR #47 squashed into `feat/thing` as `a1b2c3d`.
Handoff: `docs/handoffs/2026-07-31-thing.md`. Reuse the same checkout.

Paste this to start stage 3:

```
continue from docs/handoffs/2026-07-31-thing.md

Stage 3 — filtering. Milestone: "Job list filters by status and owner,
combinable, URL-persisted."

Checkout: /Users/x/Documents/Repository/thing. Recorded integration branch: `feat/thing`.
Inspect repository status and active tasks. When generating commands for arbitrary valid ref
names and recorded checkout paths, use POSIX-safe single-quote escaping and emit each as
shell-quoted data. Then run these commands in order:

```bash
set -euo pipefail
writer_recorded_checkout='/Users/x/Documents/Repository/thing'
cd -- "$writer_recorded_checkout"
writer_checkout=$(pwd -P)
test "$(git rev-parse --show-toplevel)" = "$writer_checkout"
writer_owner='stage-3-agent'
writer_task='stage-3-filtering'
writer_git_common_dir=$(git rev-parse --git-common-dir)
writer_lease_dir="$writer_git_common_dir/qa-writer-lease"
writer_lease_created=0
writer_cleanup_route() {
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
trap 'writer_cleanup_route' EXIT
printf '%s\n' "$writer_owner" > "$writer_lease_dir/owner"
printf '%s\n' "$writer_task" > "$writer_lease_dir/task"
printf '%s\n' "$writer_checkout" > "$writer_lease_dir/checkout"
test -z "$(git status --porcelain)"
git fetch --prune origin
git show-ref --verify --quiet 'refs/remotes/origin/feat/thing'
git switch 'feat/thing'
git merge --ff-only 'origin/feat/thing'
test "$(git rev-parse 'feat/thing')" = "$(git rev-parse 'origin/feat/thing')"
git switch -c 'feat/thing-s3' 'feat/thing'
writer_lease_created=0
trap - EXIT
npm run dev
```

These fail-fast commands require clean status, fetch the recorded integration ref, fast-forward
only from its quoted remote-tracking ref, compare local and remote commit OIDs, and create the
next stage branch from that exact verified integration ref before running the app command.
Plan: docs/plans/2026-07-31-thing.md §Stage 3 — read its verification tables before implementing.
```
````

Required contents:

| Element | Why |
|---|---|
| Handoff path | The cold session's entry point |
| Stage number + name | Unambiguous target |
| Milestone **verbatim** from the plan | The definition of done, unparaphrased |
| Persistent checkout path + recorded integration branch | The next session may start anywhere |
| Plan path + stage anchor | Sends them to the verification tables |
| Literal routing commands before the app command | Verifies the integration ref before creating the next branch |

Then stop. No summary of what you'd do next, no starting work. The user chose print-and-stop
precisely so the milestone boundary is a real beat.

### If step 3 was declined or the merge was refused

There is no next stage to hand off. Say what blocked it, name the file where it's recorded
(handoff `## Awaiting human confirmation`), and state that the PR is still open. Do not print a
next-stage prompt — it would imply a transition that didn't happen.

---

## Case B — that was the final stage

Open the integration→base PR. **Open it. Do not merge it.**

```bash
gh pr create --base <base> --head <integration> \
  --title "<workstream>: stages 1–<N>" \
  --body-file <generated>
```

Body should cover: one line per stage with its milestone and merge SHA, the full automated-check
results from the final stage, links to every handoff in `docs/handoffs/` for this workstream, and
anything still sitting in `## Awaiting human confirmation` across the stages.

If a PR already exists, update its body instead of creating a second one.

Then report:

```
All 4 stages closed. Final PR: <url> (open, targeting main — not merged)
Same checkout: /Users/x/Documents/Repository/thing on feat/thing.
Handoffs: docs/handoffs/2026-07-31-thing.md
Still unconfirmed: E2 toast contrast (staging was down)
```

The merge into the base branch is the user's call, always — regardless of what the base is named
and regardless of the protected list. Landing a whole workstream is a decision, not a step.
Cleanup of any existing worktree and the integration branch is also theirs to ask for; do not
offer to do it in the same breath as reporting the PR, and never do it unprompted.
