# Steps 6–7 — Merge once in the same checkout

Immediately before merge, re-query PR head/base/state and recompute the accepted packet/candidate digests. Recheck the dispatch root-session identity/assurance and exact transition paths too. Any wrong base, stale/changed/conflict packet, binding/evidence change, or merge conflict blocks the transition.

For v7, rerun the packet's literal read-only `step13Hook.argv` before the merge operation and require `verified`, exact existing candidate SHA, and empty issues. Re-fetch the owner comment through that helper; a changed or deleted comment or installation-tree byte blocks merge. Recheck the gate-result byte hash retained by the same closure invocation, or rerun the exact gate when that in-memory hash is unavailable.

## Protected target

Reject an integration target equal to `main`, `master`, the repository default branch, the stage branch, or any configured protected branch. The PR base must equal the packet's explicit integration target exactly.

## Merge

Immediately before the PR merge, require the shared writer-lease `guard --boundary merge`; a
nonzero result stops before mutation. Merge the exact open stage PR once using the
repository-approved strategy. Record source, target, PR/ref, strategy, and merge SHA.

Immediately before changing branches, require `guard --boundary switch`; a nonzero result stops.
Switch the same checkout to the integration branch sequentially. Immediately after the switch,
review the new branch/HEAD/index/worktree, capture its fresh repository-state digest, and before
another operation require `guard --boundary post-switch`; then verify that exact SHA is reachable
there. This does not require an integration worktree.

If the PR is already merged, compare its recorded source/target/SHA with the packet and local integration ref. A match is an idempotent retry: continue to handoff repair without another merge. A mismatch stops.

Conflicts change the candidate. Resolve only through the repository's authorized workflow, then refresh packet status, focused tests, review, and evidence before another merge attempt.

Keep the integration branch ref. Remove no worktree or integration branch during stage closure, and do not create a separate integration or stage worktree.
