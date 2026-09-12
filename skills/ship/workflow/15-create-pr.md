# Step 15: Create or update the PR/MR

Revalidate the active packet and target from step 0. In stage mode, the PR base must be the explicit integration target; protected/default substitution is forbidden.

## Existing PR

Read its head/base/state. Update the body only when head equals the stage branch and base equals the integration target. A wrong base stops; retargeting changes review scope and needs explicit authority.

## Body

Use [the PR body template](../references/pr-body-template.md). Bind summary and test plan to active-stage work-item/requirement IDs, exact commits, receipt/evidence paths and digests, resolved review findings, deviations, and remaining non-goals.

Write the rendered body to an explicit temporary body or description file created with `mktemp`. Record the exact file path, verify that it is a regular nonempty file, and install an exit trap that cleans up only that explicit temporary file. Do not place the rendered body inline in the command.

## Create

GitHub:

```bash
PR_BODY_FILE=$(mktemp "${TMPDIR:-/tmp}/ship-pr-body.XXXXXX")
trap 'rm -f -- "$PR_BODY_FILE"' EXIT
# Render the template into the verified regular, nonempty PR_BODY_FILE.
gh pr create --base "$INTEGRATION_TARGET" --head "$STAGE_BRANCH" --title "$TITLE" --body-file "$PR_BODY_FILE"
```

GitLab:

```bash
MR_DESCRIPTION_FILE=$(mktemp "${TMPDIR:-/tmp}/ship-mr-description.XXXXXX")
trap 'rm -f -- "$MR_DESCRIPTION_FILE"' EXIT
# Render the template into the verified regular, nonempty MR_DESCRIPTION_FILE.
glab mr create --target-branch "$INTEGRATION_TARGET" --source-branch "$STAGE_BRANCH" --title "$TITLE" --description "$(cat -- "$MR_DESCRIPTION_FILE")"
```

Immediately query the created/updated PR and verify exact head, base, URL, and open state. Run the installed cleanup trap after the query, and verify that it removed only the explicit temporary body or description file. Report the URL and resolved base. Do not merge here.
