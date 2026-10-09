# Step 0 — Resolve exact context

Resolve the checkout root and current branch with Git. Then read the explicit plan/packet and handoff paths supplied by the user, active workflow, or named prior handoff. Do not select the newest plan or handoff.

Before status-sensitive branch or index operations, inspect repository status and active tasks. Serialize
overlapping writers, index operations, and branch changes. Worktree names do not imply ownership.
Follow the shared [writer-lease protocol](../../ship/references/writer-lease.md) before any
mutation: run its exact acquire command, retain the unique token and exact owner, task, checkout,
and active-task identities plus the returned `owner` or `upgrader` role, and recapture the reviewed
repository-state digest at each boundary. When this workflow invokes Ship, pass the same variables
with Ship's local role set to `borrowed`; Ship returns them without release or downgrade.

## Required identity

Record:

- repository root, current/stage branch, default and configured protected branches;
- explicit plan path/digest and `implementation-plan/v1` index;
- active stage ID, verbatim milestone, work-item/requirement IDs, packet digest/status;
- dispatch `rootSessionId`, `sessionIdentityAssurance`, evidence root, exact handoff path, and exact transition-receipt path;
- exact owned paths/hunks, required receipts/evidence, and non-goals;
- packet gate hook: literal argv, cwd, contract path, receipt path, evidence root, and expected typed schema/status/plan, packet, and contract digests;
- explicit integration target and persistent checkout (preserve any legacy `kept worktree` packet field); stage PR head/base/state for v1–v4 here and for v7 after the ready gate;
- one exact handoff path carried by the workstream.

Missing or ambiguous identity stops. A packet marked `stale`, `changed`, or `conflict` returns to planning/review. The integration target must differ from the stage branch and from `main`, `master`, repository default, and every protected branch.

Validate the packet gate hook before evidence work: argv is a nonempty literal array, cwd is the exact repository root, paths equal the packet's contract/receipt/evidence bindings, and expected digests equal the resolved identities. Treat the hook as read-only and preserve its argv boundaries; never infer or rebuild a shell command. A malformed or inconsistent hook blocks closure before evidence capture.

For a current `desk-stage-packet/v5` Stage 1 v7 packet, defer this PR query and Ship invocation until steps 1–4 complete. Resolve the packet's static repository, issue, session policy, installation policy, gate hook, candidate branch, and integration target here. At step 4a, invoke Ship with that exact packet and target only after six actual row acceptances, the aggregate owner acceptance, authenticated comment, final receipt, and ready gate have been verified. Re-query the PR head commit OID, source, base, and open state; require exact candidate `HEAD`, stage branch, and integration target before checkpoint.

For v1–v4, query the PR by exact stage branch and verify its base equals the integration target. A wrong base blocks closure; report it without retargeting. If no PR exists, invoke Ship with the same packet and target, then re-query.

If the PR is already merged, verify its merge SHA is present on the integration target. Resume only the explicit handoff transition as `transition-repair`; do not repeat verification claims or merge.

Before verification, print one compact identity block containing all paths, IDs, digests, branches, milestone, receipt counts, root-session identity/assurance, and current state. Preserve those dispatch bindings unchanged through the plan gate, acceptance, closure gate, checkpoint, and handoff events; a mismatch blocks closure.
