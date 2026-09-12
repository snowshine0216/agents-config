# Step 13: Commit exact owned changes

In staged mode, compare file-content and packet digests to the passing step-7 result before staging and again after hooks. Any post-gate change invalidates that result and requires an approved ownership amendment, followed by rerun tests, independent reviews, visual evidence, user acceptance, and the exact gate. Do not commit until those refreshed bindings pass. A commit's Git metadata is recorded separately and does not excuse a file-content change.

Re-read the active packet's owned paths and owned hunks. Compare them with `git status --porcelain=v2`, `git diff`, and `git diff --cached` before staging.

Stage exact paths:

```bash
git add -- <owned-path-1> <owned-path-2>
```

When a file contains foreign hunks, stage only the owned hunks interactively and verify the cached patch. Any foreign staged path or hunk blocks the commit until it is removed from this stage without discarding the owner's work. Broad adds, directory adds, globs, and unresolved path lists are invalid.

Commit logical, bisectable units drawn only from the approved ownership set. Match existing message style, run hooks, and preserve pre-existing commits. Never amend or squash user history unless explicitly requested.

After each commit, record its SHA and exact paths/hunks, then prove the index contains no unreviewed residue. A hook failure returns to the relevant test or implementation step.

Continue to [14-push.md](14-push.md).
