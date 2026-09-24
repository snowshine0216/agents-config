# Workspace isolation

Use one persistent project checkout for planning, implementation, reviews, stages, and subagents.
Use non-protected branch isolation in that checkout; integration branches may remain refs.
Switch stage and integration branches sequentially in the same checkout. Create an additional
persistent worktree only on explicit owner instruction. Before branch, index, or write work,
inspect repository status and active tasks, then serialize writers, index, and branch operations.
Branch and worktree names do not imply ownership.

Only one named writer lease may exist per checkout. The parent/orchestrator grants it and waits
for release before another writing agent. Parallel agents in the same checkout must be read-only.
Unknown ownership stops writes, index, and branch operations.

Use a temporary verification worktree only for an existing verified runner. Record its path,
owner, and lifetime; capture `git worktree list` before and after on both success and failure;
report any leftovers.
