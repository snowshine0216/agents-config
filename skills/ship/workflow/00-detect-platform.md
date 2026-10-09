# Step 0: Detect platform and target branch

At workflow entry, before remote inspection or any possible write, follow the
[writer-lease protocol](../references/writer-lease.md). A standalone Ship invocation acquires or
atomically upgrades the lease and retains the returned `owner` or `upgrader` role. A Ship invocation
nested under stage-done reuses the caller's exact variables and sets its local role to `borrowed`.
Foreign, incomplete, or mismatched ownership stops before platform detection.

Detect GitHub/GitLab from `git remote get-url origin`, then resolve one target before any fetch, merge, diff, push, or PR operation.

## Stage workflow

When an approved active-stage packet exists, its routing fields are authoritative. Resolve and
retain these canonical values from the packet and queried repository state:

- `STAGE_BRANCH`: packet stage branch; require the current branch to match.
- `INTEGRATION_TARGET`: packet integration target.
- `CANDIDATE_SHA`: packet candidate revision; require current `HEAD` to match.
- `FROZEN_INTEGRATION_SHA`: packet frozen integration revision.
- `GATE_ARGV` and `GATE_CWD`: the packet gate hook's literal argv array and cwd.
- `PR_HEAD` and `PR_BASE`: queried PR/MR head and base when one exists; otherwise the expected
  values are `STAGE_BRANCH` and `INTEGRATION_TARGET`.

Record the plan path/digest, packet digest, stage/work-item IDs, and any literal read-only
precommit hook beside those values. Missing, ambiguous, or inconsistent values stop Ship.

Reject `INTEGRATION_TARGET` when it is `main`, `master`, the repository default branch, a
configured protected branch, or `STAGE_BRANCH`. A stage branch must target a distinct
non-protected integration branch.

## Ordinary shipping

Without an active-stage packet, set `STAGE_BRANCH` to the current branch and set
`INTEGRATION_TARGET` to the current PR/MR target when present; otherwise query the repository
default branch. Set `CANDIDATE_SHA` to current `HEAD`; leave stage-only hook and frozen-revision
values unset. If no target can be resolved, stop and request one. Never invent `main` as a fallback.

## Platform commands

- GitHub: `gh pr view --json baseRefName` then `gh repo view --json defaultBranchRef`.
- GitLab: `glab mr view -F json` then `glab repo view -F json`.
- Unknown host: use `git symbolic-ref refs/remotes/origin/HEAD`; an unresolved target stops.

Print the canonical names and values, their authority (`active-stage packet`, `existing PR`, or
repository default), and whether stage protection applies. Every later step uses these exact names.

Continue to [01-preflight.md](01-preflight.md).
