# Step 9 — Emit a fresh-session prompt and stop

Proceed only from machine transition state `handoff-committed`: exact evidence accepted, stage PR merged to the integration target, and the handoff/transition receipt committed and verified. The distinct human handoff status is `closed`. `open` or `transition-repair` reports its blocker and exact handoff path, then performs a terminal stop without a next-stage prompt.

## Next stage

Print one paste-ready block containing the explicit handoff path, next stage ID/name, next milestone copied verbatim, same persistent checkout and integration branch, plan/packet paths, stage branch to create, and literal first command. Preserve a legacy `kept worktree` field when the packet carries one, but route the next stage to the same checkout and forbid creating another worktree absent explicit owner instruction.

For role `owner` or `upgrader`, run the shared protocol's exact terminal helper and require the
role-matched `released` or `returned` result; borrowed work returns the retained lease to its caller.
Then perform the terminal stop.
Never start a second stage in the same root session; even a generic “continue” requires a fresh
session after this boundary.

## Final stage

Before releasing an owned/upgraded lease, route final-PR creation through Ship with local
`WRITER_LEASE_ROLE=borrowed`. It must capture a fresh state digest, pass `guard --boundary pr`, and
use a verified body file. Only then may it open the final integration-to-base PR for user review
with every stage milestone, merge SHA, evidence receipt, and remaining limitation. Ship returns the
lease unchanged; verify the head/base and report the PR as open. Never merge it or clean the
persistent checkout/integration branch.
