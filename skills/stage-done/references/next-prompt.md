# Step 9 — Emit a fresh-session prompt and stop

Proceed only from machine transition state `handoff-committed`: exact evidence accepted, stage PR merged to the integration target, and the handoff/transition receipt committed and verified. The distinct human handoff status is `closed`. `open` or `transition-repair` reports its blocker and exact handoff path, then performs a terminal stop without a next-stage prompt.

## Next stage

Print one paste-ready block containing the explicit handoff path, next stage ID/name, next milestone copied verbatim, kept worktree and integration branch, plan/packet paths, stage branch to create, and literal first command.

Then perform the terminal stop. Never start a second stage in the same root session; even a generic “continue” requires a fresh session after this boundary.

## Final stage

The final integration-to-base PR may be opened for user review with every stage milestone, merge SHA, evidence receipt, and remaining limitation. Verify its head/base and report it as open. Never merge it or clean the integration worktree/branch.
