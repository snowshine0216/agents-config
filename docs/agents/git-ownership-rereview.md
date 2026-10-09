# Task 3 scoped re-review

**Spec verdict: PASS for the three reviewed fixes. Quality verdict: PASS for the three reviewed fixes.** I inspected the revised helper, focused fixtures, and the report of 13 passing real-Git tests. I did not rerun the full suite or modify source files.

- `scripts/matt_ownership.py:76-92` now reads each remote symbolic `HEAD` with its full `refs/remotes/<remote>/` prefix and removes only that prefix. A nested default such as `origin/release/2026` is compared as `release/2026`; the new fixture denies it.
- `scripts/matt_git.py:107-112` checks the caller's literal path with `lexists` before resolving it, then checks the canonical path. This denies the existing broken symlink that previously redirected `create` to its missing target; the fixture checks that neither target nor branch is created.
- `scripts/matt_git.py:228-285` permits recovery only for a registered ready worker whose checkout is absent, whose branch still points to its exact ready commit, whose commit remains integrated, and whose path and branch are unattached in Git's worktree inventory. The recovery fixture exercises record-write failure, an occupied path, a foreign worktree using the branch, branch-tip drift, and lost ancestry before a successful retry and close. The normal present-worktree path still validates identity, branch, HEAD, and cleanliness before non-forced removal.

No new breakage was found within the changed logic. This is a scoped code review of the fixes; the implementation report supplies the 13-test execution evidence.
