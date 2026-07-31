# Steps 1–3 — Verify the milestone

Three sub-steps: run the blocking checks, capture the human-judgement evidence, ask once.

---

## Step 1 — Automated checks (blocking)

Run **every** `A#` row from the stage's *Verification — automated* table, in this turn, in order.
Show the real output of each. Not a summary of the output — the output.

```bash
# A1: unit tests — pass criterion: exit 0, 0 failures
npm test
```

For each row, record: the command, its exit code, and whether the pass criterion was met.

### Failure

Any A-row failing means the stage is **not done**. Stop here:

- Do not merge.
- Do not refresh the handoff as though the stage closed.
- Report which check failed, with its output, and what the pass criterion was.
- If the fix is small and obvious, say what it is — but fixing it is a new instruction, not
  part of closing the stage. Do not silently fix and re-run to manufacture a green board.

### Pre-existing failures

A check that was already failing before this stage's work is still a failure of *this gate* —
the milestone claims a working state. Say explicitly that it is pre-existing, show the evidence
(`git stash` + re-run, or the failure on the integration branch), and let the user decide. Do
not wave it through on your own authority.

### "Automated: none — <why>"

If the stage block says this instead of a table, accept it and move on. Note it in the step 3
summary so the thinness is visible rather than silent.

---

## Step 2 — Capture eyeball evidence

For each `E#` row, produce the **Evidence artifact** at the path the plan names, *before* asking
the user anything. The point is that they confirm from an artifact, not by going and driving the
app themselves.

Capture by type:

| Row's "how to get there" | How to capture |
|---|---|
| A URL | `claude-in-chrome`: navigate, screenshot to the artifact path. Load the skill first. |
| A CLI command | Run it, write stdout+stderr to the artifact path. |
| A file / generated output | Copy or excerpt it to the artifact path. |
| A rendered doc/page | Screenshot, or the rendered file itself. |

Write artifacts under the checkout root so they travel with the branch — `docs/handoffs/evidence/s<N>/`
unless the plan names a different path. Create the directory if needed.

### When capture is impossible

Service won't start, no browser available, the endpoint needs credentials you don't have —
say so. Mark that row **uncaptured** with the concrete reason. It still appears in the step 3
list, flagged, so the user knows they are confirming it blind or deferring it.

**Never** describe an artifact you did not produce. A sentence like "the table renders correctly"
with no screenshot behind it is a fabricated verification and is worse than admitting the gap.

---

## Step 3 — One confirmation

Present everything in a single `AskUserQuestion`. This is the only interaction in the whole
skill. Shape:

```
AUTO  (blocking, all must pass)
  [x] A1  unit tests           npm test              42 passing, exit 0
  [x] A2  types                tsc --noEmit          clean
  [x] A3  health               curl /api/health      200

EYEBALL (your call — evidence captured)
  1. E1  Job table sorts by date desc
         → docs/handoffs/evidence/s2/table.png
         good = newest first, no blank rows
  2. E2  Error toast readable on dark bg
         → docs/handoffs/evidence/s2/toast.png
         good = 4.5:1 contrast, no clipping

⚠ Coverage gap: milestone claims "handles 10k rows" — no A/E row proves it.

All 3 automated checks green. Confirm the 2 eyeball items above?
```

Options: **Confirm and close the stage** / **Something's wrong — stop**.

- **Confirm** → proceed to step 4 (merge).
- **Stop** → ask which item(s) and capture the reason verbatim. Write them into the handoff's
  `## Awaiting human confirmation` section, leave the PR open, do not merge. The stage stays
  open; the user fixes and re-runs `/stage-done`.

Any uncaptured evidence or coverage gap must be visible in this block. The user's single
confirmation is only meaningful if it is fully informed — burying a gap to keep the board green
defeats the entire gate.
