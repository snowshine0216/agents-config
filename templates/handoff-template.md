# Handoff — <workstream>

- Handoff path: `docs/handoffs/<date>-<stable-purpose>.md`
- Machine transition state: `<active | accepted | merged | transition-repair | handoff-committed>`
- Human handoff Status: `open | closed | transition-repair`
- Updated: `<ISO-8601 timestamp>`

## Goal

<Current approved outcome and authoritative plan link.>

## Stage status

- Plan/revision: `<path>@<revision-or-sha256>`
- Approved packet: `<path>@<sha256>`
- Active or just closed: **Stage <N> — <name>**
- Work-item IDs: `<S1.1, S1.2>`
- Requirement IDs: `<R1, R2>`
- Root session ID: `<host-provided ID or operator-attested reference>`
- Session identity assurance: `<host-provided | operator-attested>`
- Transition receipt path: `<exact path>`
- Integration branch: `<branch>`
- Kept worktree: `<absolute path>`
- Next stage: `<stage or not-applicable>`
- Next milestone (verbatim): "<exact approved-plan text or not-applicable>"
- Protected foreign work: `<paths and disposition or none>`

## Branch + PR

- Branch: `<branch>`
- PR/ref: `<URL/ref or none>`

## Evidence receipts

| Evidence | Artifact path | SHA-256 | Producing command/review | Result | Acceptance ref |
|---|---|---|---|---|---|
| <A1/E1> | `<path>` | `<sha256>` | `<literal command or review ref>` | `<pass/fail/open>` | `<user/message ref or pending>` |

## Merge receipt

| Source branch | Target branch | PR/ref | Merge SHA | Verified by |
|---|---|---|---|---|
| `<source or not-yet-merged>` | `<target>` | `<PR/ref or none>` | `<sha or none>` | `<literal git query or pending>` |

## Environment & ports

- <Service, URL/port, required setup, and secret names without values.>

## Done (with evidence)

- [ ] <Verified result> — `<evidence receipt ID>`

## Remaining (ordered)

1. [ ] <Next authorized action>

## Deviations

- none

## Awaiting human confirmation

- none

## Transition repair

- none
<!-- For transition-repair: exact missing/invalid receipt or invariant, truthful current Git state,
     repair command, and condition that returns the workstream to open or closed. -->

## Gotchas & landmines

- none

## Next command to run

```bash
<one literal command>
```
