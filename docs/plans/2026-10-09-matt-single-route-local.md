# Optional technical rationale: local Matt adoption

## Spec and acceptance

- Accepted plan: [one active Matt workflow](2026-10-09-matt-single-route.md), approved 2026-10-09; the current user request is to implement it on this host.
- Historical migration is already merged at `6f0d44190a3f52c688910508d6f7a0f716f964dc`. This follow-up applies the accepted route to the current runtimes and removes active assumptions about the previous host.
- Accepted scope: preserve current runtime bytes privately; keep the installed Matt plugin pristine; retire competing local discovery and steering; retain one material acceptance boundary, scoped local commit authority, explicit human Ship, owned checkout serialization, frontend evidence and two-axis review.
- Verification boundary: current native catalog and private local backup/restore checks establish local adoption. Historical probes remain historical; fixture passes alone do not establish a fresh real feature run.
- Dependencies: runtime preservation precedes activation; portable restoration fixtures and policy reconciliation precede final verification. No new spec approval or retired stage gate is needed for this accepted migration.

## Decisions likely to change

| Decision | Choice | Alternative | Reversal cost |
| --- | --- | --- | --- |
| Existing upstream installation | Keep native Matt 1.3.1 and reconcile discovery around it | Reinstall or patch plugin copies | Low; patching would discard the pristine-source guarantee |
| Recovery evidence | Create a local private runtime backup; retain previous-host evidence as historical | Claim the old archive exists locally | Low; exact old-host recovery remains unavailable without its original archive |
| Portable policy | Resolve the installed root from `AGENT_CONFIG_ROOT` or `~/.agents` | Embed this host's home directory in active instructions | Low; runtime receipt carries actual local paths |
| Validation | Self-contained fixture tests plus native local discovery and restore rehearsal | Reuse historical success as current proof | Moderate; a fresh multi-ticket workflow probe is separate evidence |
