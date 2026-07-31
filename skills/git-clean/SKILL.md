---
name: "git-clean"
description: "Cleans up local git branches (merged or upstream-gone), their associated worktrees, and optionally prunes remote-tracking refs and deletes merged remote branches. Use when the user says \"clean up branches\", \"clean up worktrees\", \"remove non-main branches\", \"prune remote branches\", or similar git housekeeping requests."
---

# git-clean

Removes stale local branches and their worktrees safely. A deterministic script
does the git work; you decide dry-run vs. execute from what the user asked for.

## What the script does

`scripts/git-clean.sh` (dry-run by default — deletes nothing until `--execute`):

- **Candidates:** branches merged into the default branch, plus branches whose
  upstream is `[gone]`.
- **Protected (never deleted):** `main`, `master`, `m2021`, `develop`, the current
  branch, the repo default branch (`origin/HEAD`), and any branch with an open PR
  (via `gh`; skipped gracefully when `gh` is absent or unauthed).
- For each doomed branch it removes the branch's worktree first, then deletes the
  branch, then runs `git worktree prune`.
- Prints a plan table (BRANCH / REASON / ACTION / WORKTREE) before doing anything.

Flags:

| Flag | Effect |
|------|--------|
| `--dry-run` | Print the plan, change nothing. **Default.** |
| `--execute` | Actually remove worktrees and delete branches. |
| `--remote` | Also `git remote prune origin` and delete remote branches fully merged into the default branch. |
| `--include-unmerged` | Also delete `[gone]` branches that are **not** merged into the default branch (would otherwise be skipped). |

## Workflow

1. **Always dry-run first** to produce the plan:
   ```bash
   bash scripts/git-clean.sh --dry-run
   ```
   Add `--remote` here too if the user mentioned remotes, so the plan is complete.
2. **Show the user the plan table** and what would be deleted vs. kept.
3. **Execute** when either (a) the user confirms, or (b) their original request was
   already an explicit deletion order (e.g. "clean up all the non-main branches and
   worktrees", "yes, remote branches too"):
   ```bash
   bash scripts/git-clean.sh --execute            # add --remote only if they asked
   ```
4. Report which branches/worktrees were removed.

## Rules

- Never pass `--include-unmerged` unless the user explicitly asks to drop unmerged
  or force-delete branches. Gone-but-unmerged branches may hold unpushed work, so
  by default they show in the plan as `skip`.
- Only add `--remote` when the user mentions remote branches or pruning the remote.
  It deletes branches on `origin` — surface that in the plan before executing.
- The script must run from inside the target repository (it exits otherwise). If the
  user points at another repo, `cd` there first.
- Deletions use `git branch -d` where the branch is verified merged, falling back to
  `-D`; worktree removal uses `--force`. The main/default worktree is never removed.

## Quick start

```bash
# Preview (safe, default):
bash scripts/git-clean.sh

# User said "clean up all non-main branches and worktrees":
bash scripts/git-clean.sh --execute

# User said "...and prune the remote / delete merged remote branches too":
bash scripts/git-clean.sh --execute --remote
```
