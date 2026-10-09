# Step 3: Merge the verified target before tests

Tests run against the target-integrated state.

Before the fetch, revalidate the retained writer-lease role, token, identities, and active task from
step 0. Capture the reviewed repository state; a foreign or incomplete lease stops first.

For an active stage, require the current branch to equal `STAGE_BRANCH` and the resolved target to
equal `INTEGRATION_TARGET`. Re-read both immediately before:

```bash
git fetch origin "$INTEGRATION_TARGET"
```

For a staged packet with a frozen integration binding, check it **after the fetch and before the
merge**. Resolve `origin/$INTEGRATION_TARGET` to a full commit OID and require it to equal
`FROZEN_INTEGRATION_SHA`. Require `FROZEN_INTEGRATION_SHA` to be an ancestor of
`CANDIDATE_SHA`. If either check fails, stop before any merge or other mutation. A changed base
invalidates candidate evidence and acceptance bindings; return to candidate preparation.

Then, for either stage route, run:

Immediately before the merge, require the bundled writer-lease
`guard --boundary merge` to verify the exact token, identities, active task, and reviewed status.
Any nonzero result stops before the command.

```bash
git merge "origin/$INTEGRATION_TARGET" --no-edit
```

For ordinary shipping, use the explicit target resolved in step 0. Never substitute the default branch during this step.

Any merge conflict stops the workflow. Record the conflicting paths and current index; conflict resolution changes the candidate and therefore requires refreshed packet status, tests, review, and evidence. Do not auto-resolve logic, regenerate lockfiles, or commit a merge on the user's behalf inside this step.

For an already-committed staged candidate, only an already-up-to-date merge is valid: verify
`HEAD` still equals `CANDIDATE_SHA` and the tracked-source digest still matches the packet after
the command. Any new merge commit or content change invalidates the candidate and stops shipping.
For other packets, an already-up-to-date result is valid only when the fetched ref and target still
match the recorded identities.

Continue to [04-test-bootstrap.md](04-test-bootstrap.md).
