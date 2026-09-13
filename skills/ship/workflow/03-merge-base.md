# Step 3: Merge the verified target before tests

Tests run against the target-integrated state.

For an active stage, require `<target>` to equal the packet's explicit integration target and the current branch to equal its stage branch. Re-read both immediately before:

```bash
git fetch origin <target>
git merge origin/<target> --no-edit
```

For ordinary shipping, use the explicit target resolved in step 0. Never substitute the default branch during this step.

Any merge conflict stops the workflow. Record the conflicting paths and current index; conflict resolution changes the candidate and therefore requires refreshed packet status, tests, review, and evidence. Do not auto-resolve logic, regenerate lockfiles, or commit a merge on the user's behalf inside this step.

An already-up-to-date result is valid only when the fetched ref and target still match the recorded identities.

Continue to [04-test-bootstrap.md](04-test-bootstrap.md).
