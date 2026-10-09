# Step 15: Create or update the PR/MR

Revalidate the active packet and target from step 0. In stage mode, the PR base must be the explicit integration target; protected/default substitution is forbidden.

When the packet binds an existing candidate, bind this operation to `CANDIDATE_SHA`. Before
creating a new PR, rerun the literal read-only helper from its packet cwd, require its typed
`verified` result and unchanged local identity/evidence, and query the remote `STAGE_BRANCH` OID;
require it to equal `CANDIDATE_SHA`. If a PR already exists, query `PR_HEAD`, `PR_BASE`, head OID,
and state before changing its body. Require the head OID to equal `CANDIDATE_SHA`, `PR_HEAD` to
equal `STAGE_BRANCH`, `PR_BASE` to equal `INTEGRATION_TARGET`, and state to be open. Drift stops
without retargeting or merging. After creating or updating the PR, rerun the helper and re-query
the same identities. Every packet-declared comment, installation, receipt, result, artifact, and
captured gate-result binding remains part of this boundary check.

## Existing PR

Read its head/base/state. Update the body only when `PR_HEAD` equals `STAGE_BRANCH` and `PR_BASE`
equals `INTEGRATION_TARGET`. A wrong base stops; retargeting changes review scope and needs
explicit authority.

## Body

Use [the PR body template](../references/pr-body-template.md). Bind summary and test plan to active-stage work-item/requirement IDs, exact commits, receipt/evidence paths and digests, resolved review findings, deviations, and remaining non-goals.

Write the rendered body to an explicit temporary body or description file created with `mktemp`. Record the exact file path, verify that it is a regular nonempty file, and install an exit trap that cleans up only that explicit temporary file. Do not place the rendered body inline in the command.

## Create

Immediately before create or update, require the bundled writer-lease `guard --boundary pr` to
verify the exact token, identities, active task, and reviewed status. Any nonzero result stops
before the remote mutation. Run the guard after rendering and validating the body file.

GitHub:

```bash
PR_BODY_FILE=$(mktemp "${TMPDIR:-/tmp}/ship-pr-body.XXXXXX")
trap 'rm -f -- "$PR_BODY_FILE"' EXIT
# Render the template into the verified regular, nonempty PR_BODY_FILE.
test -f "$PR_BODY_FILE"
test ! -L "$PR_BODY_FILE"
test -s "$PR_BODY_FILE"
WRITER_STATUS_SHA256=$(python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" status \
  --checkout "$WRITER_CHECKOUT" --format value)
python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" guard --boundary pr \
  --checkout "$WRITER_CHECKOUT" --owner "$WRITER_OWNER" --task "$WRITER_TASK" \
  --active-task "$WRITER_ACTIVE_TASK" --token "$WRITER_TOKEN" \
  --expected-status-sha256 "$WRITER_STATUS_SHA256"
if [ "$PR_EXISTS" = 1 ]; then
  gh pr edit "$PR_NUMBER" --body-file "$PR_BODY_FILE"
else
  gh pr create --base "$INTEGRATION_TARGET" --head "$STAGE_BRANCH" --title "$TITLE" --body-file "$PR_BODY_FILE"
fi
```

GitLab:

```bash
MR_DESCRIPTION_FILE=$(mktemp "${TMPDIR:-/tmp}/ship-mr-description.XXXXXX")
trap 'rm -f -- "$MR_DESCRIPTION_FILE"' EXIT
# Render the template into the verified regular, nonempty MR_DESCRIPTION_FILE.
test -f "$MR_DESCRIPTION_FILE"
test ! -L "$MR_DESCRIPTION_FILE"
test -s "$MR_DESCRIPTION_FILE"
WRITER_STATUS_SHA256=$(python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" status \
  --checkout "$WRITER_CHECKOUT" --format value)
python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" guard --boundary pr \
  --checkout "$WRITER_CHECKOUT" --owner "$WRITER_OWNER" --task "$WRITER_TASK" \
  --active-task "$WRITER_ACTIVE_TASK" --token "$WRITER_TOKEN" \
  --expected-status-sha256 "$WRITER_STATUS_SHA256"
if [ "$PR_EXISTS" = 1 ]; then
  glab mr update "$PR_NUMBER" --description-file "$MR_DESCRIPTION_FILE"
else
  glab mr create --target-branch "$INTEGRATION_TARGET" --source-branch "$STAGE_BRANCH" \
    --title "$TITLE" --description-file "$MR_DESCRIPTION_FILE"
fi
```

Immediately query the created/updated PR and verify exact head, base, URL, and open state. Run the
installed cleanup trap after the query, and verify that it removed only the explicit temporary body
or description file. For `owner` or `upgrader`, run the exact terminal helper and require the
role-matched `released` or `returned` result; if `borrowed`, return the retained lease unchanged to
the stage-done caller. Then report the URL and resolved base. Do not merge here.
