# Step 0 — Resolve exact context

Resolve the checkout root and current branch with Git. Then read the explicit plan/packet and handoff paths supplied by the user, active workflow, or named prior handoff. Do not select the newest plan or handoff.

## Required identity

Record:

- repository root, current/stage branch, default and configured protected branches;
- explicit plan path/digest and `implementation-plan/v1` index;
- active stage ID, verbatim milestone, work-item/requirement IDs, packet digest/status;
- dispatch `rootSessionId`, `sessionIdentityAssurance`, evidence root, exact handoff path, and exact transition-receipt path;
- exact owned paths/hunks, required receipts/evidence, and non-goals;
- packet gate hook: literal argv, cwd, contract path, receipt path, evidence root, and expected typed schema/status/plan, packet, and contract digests;
- explicit integration target, stage PR head/base/state, and kept worktree;
- one exact handoff path carried by the workstream.

Missing or ambiguous identity stops. A packet marked `stale`, `changed`, or `conflict` returns to planning/review. The integration target must differ from the stage branch and from `main`, `master`, repository default, and every protected branch.

Validate the packet gate hook before evidence work: argv is a nonempty literal array, cwd is the exact repository root, paths equal the packet's contract/receipt/evidence bindings, and expected digests equal the resolved identities. Treat the hook as read-only and preserve its argv boundaries; never infer or rebuild a shell command. A malformed or inconsistent hook blocks closure before evidence capture.

Query the PR by exact stage branch and verify its base equals the integration target. A wrong base blocks closure; report it without retargeting. If no PR exists, invoke Ship with the same packet and target, then re-query.

If the PR is already merged, verify its merge SHA is present on the integration target. Resume only the explicit handoff transition as `transition-repair`; do not repeat verification claims or merge.

Before verification, print one compact identity block containing all paths, IDs, digests, branches, milestone, receipt counts, root-session identity/assurance, and current state. Preserve those dispatch bindings unchanged through the plan gate, acceptance, closure gate, checkpoint, and handoff events; a mismatch blocks closure.
