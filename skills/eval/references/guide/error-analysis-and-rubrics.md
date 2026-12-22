# Error analysis and rubrics

Read this at steps 2 and 3, before writing any check.

Follows ideas from the course "Evaluating AI Systems" by Marina Wyss (github.com/MarinaWyss/evaluating-ai-systems), in our own words.

## Error analysis

1. Get test questions. Prefer real ones.
2. Run them and save the full trace, not only the answer.
3. Read each trace and label it.

What "good" means comes from three places: existing rules, subject experts, and what the traces show.

**Open coding.** Write a note in your own words about what went wrong. Do not pick a category yet.

**Axial coding.** Then group the notes. These groups are starting points, not a fixed list.

| Group | What happened |
|---|---|
| Judgment | It had the right information and decided wrongly |
| Groundedness | It used the wrong evidence, or claimed things nothing supports |
| Execution | A required step was skipped or botched |
| Completion | It claimed success, or said the work was done, when it was not |
| Propagation | An early mistake was carried into later steps |

Start near 100 traces and code them in rounds. Stop when new traces bring no new kind of failure. Report how many you read, and the shortfall if fewer than 100.

For a guided review with a review page, see [error-discovery.md](../upstream/error-discovery.md). For a labeling screen only, see [build-review-interface.md](../upstream/build-review-interface.md). Both write files, so ask first.

## One rubric per failure mode

| Part | Content |
|---|---|
| Name and definition | Something a reader can observe |
| PASS and FAIL | A clear line between them |
| Edge cases | How to decide the hard ones |
| Examples | Two or more per label, including a borderline one |
| Ignore | What must not affect the label |
| Version and changelog | What changed, and when |

Code checks need less: definition, PASS, FAIL and one example of each. Exact format: [contracts.md](../contracts.md).

## Test the rubric

Two people label the same 10 to 20 traces without seeing each other's work.

- **Raw agreement:** matching labels divided by all labels.
- **Cohen's kappa:** (observed - chance) / (1 - chance). Above 0.6 is acceptable, above 0.8 is strong.
- Show the counts beside kappa. With 10 to 20 traces it is a rough signal. When chance agreement is 1, kappa is undefined.
- Three or more raters need Fleiss' kappa. Scales such as 1 to 5 need weighted kappa. We support neither yet, so say so instead of using Cohen's.

## Fix disagreements

1. Find the traces where labels differ.
2. Find why: unclear wording, a missing edge case, or missing information.
3. Fix the rubric.
4. Relabel a fresh batch. Old traces are already discussed and will agree too easily.

Then raise the version, add a changelog line, and confirm or relabel every label the change affects. Until then those labels are stale.
