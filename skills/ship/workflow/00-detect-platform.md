# Step 0: Detect platform and target branch

Detect GitHub/GitLab from `git remote get-url origin`, then resolve one target before any fetch, merge, diff, push, or PR operation.

## Stage workflow

When an approved active-stage packet exists, its **explicit integration target** is authoritative. Record the plan path/digest, packet digest, stage/work-item IDs, current branch, and integration target. Missing or ambiguous values stop Ship.

Reject the target when it is `main`, `master`, the repository default branch, a configured protected branch, or the stage branch itself. A stage branch must target a distinct non-protected integration branch.

## Ordinary shipping

Without an active-stage packet, use the current PR/MR target when present; otherwise query the repository default branch. If neither can be resolved, stop and request an explicit target. Never invent `main` as a fallback.

## Platform commands

- GitHub: `gh pr view --json baseRefName` then `gh repo view --json defaultBranchRef`.
- GitLab: `glab mr view -F json` then `glab repo view -F json`.
- Unknown host: use `git symbolic-ref refs/remotes/origin/HEAD`; an unresolved target stops.

Print the target, its authority (`active-stage packet`, `existing PR`, or `repository default`), and whether stage protection applies. Store it as `<target>` for every later step.

Continue to [01-preflight.md](01-preflight.md).
