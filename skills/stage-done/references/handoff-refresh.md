# Steps 5 and 8 — Checkpoint and close the exact handoff

Use the installed `handoff` skill only for the post-merge transition records. The pre-merge checkpoint is an immutable artifact under the packet's declared evidence root. Preserve the gate result's actual flattened `personalInstallationDigest`, complete session assurance tuple, handoff path, and transition-receipt path in every checkpoint and handoff event.

## Durable pre-merge checkpoint

After the final gate passes, write one content-addressed pre-merge checkpoint under the declared evidence root. Bind the plan and packet IDs/digests, accepted `evidenceSha256`, typed gate result, user-acceptance reference, source/target/PR identity, candidate tree, persistent checkout, any exact legacy `kept worktree` field only when the packet already carries it, milestone verbatim, and all six session/transition fields.

Write, hash, and read back the bytes before merge, recomputing the same SHA-256. Record the artifact path and digest in the closure trace. The checkpoint remains external evidence: never stage, commit, or push it to integration. Its path must be disjoint from the stage-owned handoff and transition-receipt paths, preventing a pre-merge overlap with the stage PR.

A write, hash, readback, location, or binding failure blocks merge; it is not `transition-repair` because the stage has not merged. After verification, re-query PR head/base/state and mergeability without changing the candidate.

## Post-merge handoff

After the merge SHA is verified in the same checkout on integration, write the exact handoff and transition receipt once. Record machine transition state `handoff-committed` separately from human handoff status `closed`, plus the merge SHA, checkpoint artifact SHA-256, accepted `evidenceSha256`, source/target/PR identity, persistent checkout (and any legacy `kept worktree` field), next milestone verbatim, and all seven flattened gate-result boundary fields.

Immediately before staging or committing the two paths, capture a fresh reviewed repository-state
digest and require the shared writer-lease `guard --boundary commit`. Stage only those exact two paths
and review the exact index. Capture a new state digest and require `guard --boundary commit` again
immediately before committing once. Capture the post-commit state and require
`guard --boundary push` immediately before push, and re-read them from integration. Record the handoff commit SHA
and verify its reachability. The machine reaches `handoff-committed` only after every check passes;
the human-facing handoff may then say `closed`. Otherwise record `transition-repair` and repair the
post-merge handoff before emitting a next-stage prompt.

On retry, verify the existing merge SHA and external checkpoint digest first. Repair the same transition paths without merging again, duplicating receipts, or advancing stages.

For a v2 closure, keep post-merge metadata outside the frozen pre-merge execution digest. After merge, validate a `cdt-terminal-metadata/v1` record against the accepted head, merge commit, exact metadata artifact hashes, and authoritative reachability. Its `executionPacketDigest` points to the frozen packet; the terminal record does not feed its own digest back into that packet. A metadata-only handoff commit therefore requires terminal validation and reachability proof, not recapture of unchanged stage evidence.
