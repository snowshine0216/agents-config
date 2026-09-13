# Steps 6–7 — Merge once and keep the worktree

Immediately before merge, re-query PR head/base/state and recompute the accepted packet/candidate digests. Recheck the dispatch root-session identity/assurance and exact transition paths too. Any wrong base, stale/changed/conflict packet, binding/evidence change, or merge conflict blocks the transition.

## Protected target

Reject an integration target equal to `main`, `master`, the repository default branch, the stage branch, or any configured protected branch. The PR base must equal the packet's explicit integration target exactly.

## Merge

Merge the exact open stage PR once using the repository-approved strategy. Record source, target, PR/ref, strategy, and merge SHA. Switch/pull the integration worktree and verify that exact SHA is reachable there.

If the PR is already merged, compare its recorded source/target/SHA with the packet and local integration ref. A match is an idempotent retry: continue to handoff repair without another merge. A mismatch stops.

Conflicts change the candidate. Resolve only through the repository's authorized workflow, then refresh packet status, focused tests, review, and evidence before another merge attempt.

Keep the integration branch and worktree. Remove no worktree or integration branch during stage closure.
