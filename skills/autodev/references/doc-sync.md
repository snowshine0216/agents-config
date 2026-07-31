# Phase 3 — Doc sync

Goal: ensure `CONTEXT.md`, `docs/adr/`, and `README.md` (where present) reflect the cumulative functional changes of the run. Runs **once** at the end of Phase 2, before final-validation close-out. This is the run-level gate that protects goal 3 (docs stay current).

## When it runs

After all per-item merges have landed on the feature branch, before [final-validation.md](final-validation.md) closes the run.

Doc-sync is **run-level, not per-item** — most doc updates were written inline by each item's [grill.md](grill.md) phase. Doc-sync is the safety net that catches:

- Docs that should have been updated by grill but weren't (e.g. items skipped grill in plan mode, or grill committed partial doc updates)
- ADRs whose Consequences drifted during implementation
- README updates triggered by cross-item interactions

## What doc-sync checks

For the entire run:

1. `git diff <base>...<feature-branch> --name-only` — list all changed source files.
2. `git diff <base>...<feature-branch> -- 'CONTEXT.md' 'docs/adr/**' 'README.md' '**/README.md'` — what docs already changed?
3. **Cross-check:**
   - For each new public-facing concept introduced (new entity, new endpoint, new CLI flag, new config key), is it reflected in `CONTEXT.md` or the relevant README?
   - For each load-bearing architectural decision made during the run, is there an ADR? (Apply the grill skill's three-of-three rule: hard-to-reverse + surprising + real trade-off.)
   - For each grill phase that wrote an ADR, does the ADR's `Consequences` section still match the implemented behavior?

## Findings → resolution

| Finding | Resolution path |
|---|---|
| Missing glossary entry for new concept | Append to `CONTEXT.md`, commit `doc-sync: add <term> to glossary`. |
| Missing ADR for load-bearing decision | Create the ADR using `docs/adr/NNNN-<slug>.md` numbering, commit `doc-sync: ADR <N> — <title>`. |
| ADR Consequences drifted from impl | Update the ADR's `Consequences` section, commit `doc-sync: ADR <N> consequences refresh`. |
| README out of date | Update inline, commit `doc-sync: README — <one-line summary>`. |
| Ambiguous: load-bearing decision made by impl without grill capturing it, rationale unclear | **Do not auto-resolve.** Write the finding to `<run-dir>/PROGRESS.md` under "Doc sync findings" and leave the run open for human review. |

The principle: **doc-sync can auto-write docs that capture decisions already made, but cannot auto-write decisions that were never made.** Decision-shaped gaps escalate.

## Verdict file (`<run-dir>/doc-sync.md`)

Run-level (not per-item). First line MUST start `Verdict: `.

```
Verdict: PASS
Files changed in run: <N>
Doc files already changed: <M>
Findings: <K>
Findings auto-resolved: <K1>
Findings requiring human review: <K2>

## Findings
- <finding> — <resolution: commit SHA | escalated to PROGRESS.md>
```

`Verdict: PASS` only when `K2 == 0`. Otherwise the run does not close out cleanly — [final-validation.md](final-validation.md) holds the close-out and surfaces the escalated findings to the user.

## Apply `verification-before-completion`

Do not write `Verdict: PASS` without:
1. Running the `git diff` commands in this message.
2. Reading the diff output.
3. Actually creating/committing any auto-resolvable doc updates (not just listing them).

## Red flags

| Thought | Reality |
|---------|---------|
| "Grill already updated docs, doc-sync is redundant" | Grill is per-item. Cross-item interactions and impl-time decisions can introduce new concepts after grill ran. doc-sync is the run-level safety net. |
| "No new entities, no doc-sync needed" | Run the diff. Concepts hide in renamed fields, new config keys, new error codes. |
| "I'll defer doc updates to a follow-up PR" | No. The grill skill says CONTEXT.md must reflect the current language; deferring violates that. Auto-resolve here or escalate. |
| "Auto-write an ADR for the decision the impl agent made" | Only if the decision and rationale are clear from the impl agent's report or the code. If you have to guess at the rationale, escalate. |

## Output

1. Verify `<run-dir>/doc-sync.md` exists and `grep -q "^Verdict: PASS"` succeeds (or K2 > 0 → escalate).
2. Update PROGRESS.md run-level doc-sync row.
3. If PASS → proceed to the final `verify` smoke-test in [final-validation.md](final-validation.md).
4. If escalated → final-validation does NOT close the run; surface the findings to the user.
