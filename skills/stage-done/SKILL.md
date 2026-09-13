---
name: "stage-done"
description: "Close one approved stage: verify exact work-item receipts and human evidence, merge only to its integration target, commit its explicit handoff, and emit a fresh-session prompt without starting the next stage."
---

# Stage-done

Close one approved active stage. The plan's verbatim milestone, work-item packet, evidence requirements, integration target, and explicit handoff path define the transition.

## Sequence

| # | Completion criterion | Reference |
|---|---|---|
| 0 | Repository, plan/packet, active stage, exact handoff path, PR, and integration target resolved | [resolve.md](references/resolve.md) |
| 1 | Every current item/test receipt passes and matches code/source/plan identity | [verify.md](references/verify.md) |
| 2 | Every required visual/data artifact is captured and accepted | [verify.md](references/verify.md) |
| 3 | One informed user confirmation binds the displayed packet | [verify.md](references/verify.md) |
| 4 | Exact read-only packet gate returns its matching typed result with no issues | [verify.md](references/verify.md) |
| 5 | Durable pre-merge checkpoint is written, hashed, and read back under the evidence root | [handoff-refresh.md](references/handoff-refresh.md) |
| 6 | Stage PR merges once into the verified integration target | [merge.md](references/merge.md) |
| 7 | Worktree remains and exact merge identity is recorded | [merge.md](references/merge.md) |
| 8 | Post-merge handoff and receipt bind the merge SHA and reach `handoff-committed` | [handoff-refresh.md](references/handoff-refresh.md) |
| 9 | Fresh-session prompt is printed, followed by terminal stop | [next-prompt.md](references/next-prompt.md) |

Read each reference only when its step begins.

## Blocking states

Missing visual evidence, a stale/changed/conflict packet, failed or skipped tests, changed code/source/plan/evidence digests, foreign staged paths/hunks, wrong PR base, unresolved merge conflict, missing acceptance, a gate nonzero exit, typed gate issues, or changed flattened installation/session/path bindings blocks merge.

`main`, `master`, the repository default branch, every configured protected branch, and an integration target equal to any protected value are rejected as stage integration targets. The stage PR must target the exact distinct integration branch approved by the packet.

If the merge succeeded but handoff writing, exact staging, commit, or push fails, record `transition-repair`. An idempotent retry verifies the existing merge SHA and resumes handoff repair without merging again.

## Invariants

- Fresh outputs only; headings, timestamps, and keyword matches are not completion evidence.
- Exact owned paths and hunks only; preserve every foreign change.
- The integration worktree survives.
- Evidence acceptance, external checkpoint, merge, and handoff commit are separate recorded states.
- Machine transition state `handoff-committed` is distinct from human handoff status `closed`.
- One accepted `evidenceSha256` and all six session/transition fields remain exact through gate, checkpoint, handoff, and receipt.
- Terminal stop follows closure or repair reporting. Never start a second stage in the same root session.
- A final integration-to-base PR may be opened for later review, but this skill never merges it.
