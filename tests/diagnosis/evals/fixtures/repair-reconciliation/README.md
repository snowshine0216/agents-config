# Repair reconciliation fixtures

This corpus supplies sanitized, replayable evidence for eval IDs 6–11. Each
input file contains only the artifacts named by its `allowedArtifactIds` entry
in `catalog.json`. Evaluators receive one input file and its prompt; they do not
receive the rubric or another case.

`catalog.json` binds each case to its eval ID, evidence cutoff, relative input
path, and exact SHA-256. `pre-repair-confound` contains only evidence available
before any repair or follow-up comment. Expected conclusions live separately in
`../../rubrics/repair-reconciliation.md`.

Mutable transcripts, grades, retries, and review notes belong under the primary
checkout at `output/skill-evals/diagnosis-repair-hardening/global/`. The tracked
`acceptance-receipt.json` is created only after native baseline and candidate
runs; it must summarize actual hashes and verdicts and must never stand in for
the mutable evidence.

Verify the receipt's grading file and every native output without changing the
evidence root:

```bash
node skills/diagnosing-bugs/evals/acceptance-evidence-verifier.mjs \
  --receipt skills/diagnosing-bugs/evals/fixtures/repair-reconciliation/acceptance-receipt.json \
  --evidence-root /absolute/path/to/primary/output/skill-evals/diagnosis-repair-hardening/global
```

The verifier resolves each run's `gradingSource` below that root, selects the
exact `caseId`/`version`/`repetition` record, and binds its output path and
verdict maps to the receipt. `gradingRecordSha256` is the SHA-256 of the UTF-8
bytes from `JSON.stringify(record)` on that parsed source record; property order
is therefore the order stored in the source JSON.

The corpus is synthetic. It contains no customer host, credential, report ID,
or copied product source. A failed run remains in the mutable evidence root and
cannot be replaced retrospectively.
