# Model-routing release acceptance

Scope: the approved model-routing design and completed cost/quality pilot, plus the in-scope mapping repair required by the human's 2026-10-10 Ship invocation. The 15 unrelated dirty path states are preserved and excluded from this release.

| Requirement | Implementation and evidence |
| --- | --- |
| Pinned roles, supported floors, safe defaults | `codex/model-routing.json`, ten role definitions, installer tests and passing installed/source check |
| Portable configuration and preserved user settings | Migration composition, foreign-host receipt checks and installer preservation tests |
| Observed native models rather than inferred defaults | Runtime identity, fork, assignment-boundary and missing/mismatched-observation tests; private native rehearsal receipts |
| Independent exact-candidate Sol reviews and verified integration | Audit role/axis/revision/commit/concurrency tests, native failed-terminal and author/reviewer-reuse regressions, and a fresh Ship routing audit |
| Owned execution, escalation and release boundaries | Policy pointers, two-failure selection tests and native ownership/role rehearsals; existing Git/Ship gates retained |
| Representative cost and quality trial | Four paired tasks and 45 native calls reconciled against raw usage; unchanged oracles, negative results and estimated-credit limits retained in `model-routing-trial.md` |
| Valid mapped cherry-picks without losing whitespace/location sensitivity | Replay the worker tree change in a disposable Git object store and compare exact resulting trees; three actual cherry-pick regressions fail before repair and pass after; wrong-location, edited newline and indentation differences remain rejected; source objects/HEAD unchanged |

Ship verification uses an exported candidate tree containing committed files and only accepted review repairs. This excludes uncommitted foreign helpers/deletions and establishes which code is actually being released. Test counts and exact candidate results are recorded in the private release receipt. The separate 124-test pilot verification included 17 tests from unrelated uncommitted work; its count is historical, not the release-tree count. Three diagnosis tests pass in the original repository because their archive check requires real Git history; those diagnosis files are unchanged by this branch.

No frontend, database, published package or external library dependency changes are present. The internal scripts are distributed through this configuration repository. The parallel workflow's bound source/plugin/Ship/installed-role fingerprints remain unchanged. Final exact-candidate review, routing, branch-policy and PR metadata receipts are retained privately under `~/.codex/model-routing-rehearsals/ship-20261010/`.
