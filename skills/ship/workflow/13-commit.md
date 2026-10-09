# Step 13: Commit exact owned changes

## Already-committed stage candidate

When the active packet binds an existing candidate through a literal `step13Hook`, first hash the
raw bytes at its gate-result path. Require the hash to equal the exact returned-stdout SHA-256
retained **in memory** at step 7. If this Ship invocation was restarted and has no in-memory
digest, rerun step 7. Any mismatch blocks Ship.

Execute the literal `step13Hook.argv` array from `step13Hook.cwd`, without a shell or reconstructed
command string; the packet's literal values are authoritative. Require exit zero, the hook's exact
expected schema and `verified` status, empty typed issues, and `codeRevision` equal to
`CANDIDATE_SHA`. The read-only helper must check the captured gate result, receipt bytes, current
`HEAD`, tracked-source digest, `FROZEN_INTEGRATION_SHA`, `STAGE_BRANCH`, clean Git state, and the
framed evidence digest. Re-read `HEAD`, the tracked-source digest, and the captured-result hash
after the helper; require all to equal the verified identities. Any mismatch returns to candidate
preparation and fresh evidence, acceptance, and gate.

Record `CANDIDATE_SHA` as the stage commit and continue to step 14. This route stages nothing,
invokes no commit hooks, and makes no new commit. For every other packet, follow the existing
commit procedure below. Any additional packet fields are verified through the literal helper,
not version-specific executable prose.

## Existing commit procedure

In staged mode, compare file-content and packet digests to the passing step-7 result before staging and again after hooks. Any post-gate change invalidates that result and requires an approved ownership amendment, followed by rerun tests, independent reviews, visual evidence, user acceptance, and the exact gate. Do not commit until those refreshed bindings pass. A commit's Git metadata is recorded separately and does not excuse a file-content change.

Re-read the active packet's owned paths and owned hunks. Compare them with `git status --porcelain=v2`, `git diff`, and `git diff --cached` before staging.

Immediately before staging, require the bundled writer-lease `guard --boundary commit` to verify
the exact token, identities, active task, and reviewed state. After staging, review the exact index,
capture a new repository-state digest, and require the same guard again immediately before each
commit. Any nonzero result stops before index or commit mutation.

Stage exact paths:

```bash
git add -- <owned-path-1> <owned-path-2>
```

When a file contains foreign hunks, stage only the owned hunks interactively and verify the cached patch. Any foreign staged path or hunk blocks the commit until it is removed from this stage without discarding the owner's work. Broad adds, directory adds, globs, and unresolved path lists are invalid.

Commit logical, bisectable units drawn only from the approved ownership set. Match existing message style, run hooks, and preserve pre-existing commits. Never amend or squash user history unless explicitly requested.

After each commit, record its SHA and exact paths/hunks, then prove the index contains no unreviewed residue. A hook failure returns to the relevant test or implementation step.

Continue to [14-push.md](14-push.md).
