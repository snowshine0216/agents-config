# Workspace isolation

Use one persistent project checkout for planning, implementation, reviews, stages, and subagents.
Use non-protected branch isolation in that checkout; integration branches may remain refs.
Switch stage and integration branches sequentially in the same checkout. Create an additional
persistent worktree only on explicit owner instruction. Before branch, index, or write work,
inspect repository status and active tasks, then serialize writers, index, and branch operations.
Branch and worktree names do not imply ownership.

Only one named writer lease may exist per checkout. The parent/orchestrator grants it and waits
for release before another writing agent. Parallel agents in the same checkout must be read-only.
Unknown ownership stops writes, index, and branch operations; never steal an existing or stale
lease.

Use one canonical repo-wide lease directory, `$(git rev-parse --git-common-dir)/qa-writer-lease`.
One writing checkout per repo is permitted; verification worktrees are read-only. The lease
records owner, task, and checkout identity. Acquire it atomically before writes, index work, or
branch operations in this standalone, fail-closed block:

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

Existing, unknown, or stale ownership stops work; inspect and escalate rather than removing the
lease. After index/branch work, release only its own lease in this standalone, fail-closed block:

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

Do not release another writer's lease.

Use a temporary verification worktree only for an existing verified runner. Record its path,
owner, and lifetime; capture `git worktree list` before and after on both success and failure;
report any leftovers.
