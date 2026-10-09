# Matt owned-worktree Git wrapper

Run `python3 scripts/matt_git.py` with the same named identity options on every command. `ROOT` is the existing coordinator checkout, `RUN` is a new run ID, and each worker has its own owner ID and new checkout path.

```sh
python3 scripts/matt_git.py start --checkout ROOT --owner COORD --run-id RUN --integration integration/RUN --base main
python3 scripts/matt_git.py create --checkout ROOT --owner COORD --run-id RUN --ticket T1 --worker-owner WORKER --branch ticket/T1 --path /tmp/T1
python3 scripts/matt_git.py run --checkout /tmp/T1 --owner WORKER --run-id RUN -- git add source.txt
python3 scripts/matt_git.py run --checkout /tmp/T1 --owner WORKER --run-id RUN -- git commit -m implement-T1
python3 scripts/matt_git.py finish --checkout /tmp/T1 --owner WORKER --run-id RUN
python3 scripts/matt_git.py run --checkout ROOT --owner COORD --run-id RUN -- git merge --no-ff ticket/T1
python3 scripts/matt_git.py remove --checkout ROOT --owner COORD --run-id RUN --path /tmp/T1
python3 scripts/matt_git.py close --checkout ROOT --owner COORD --run-id RUN
```

All shared Git/ref/index operations use `run` or the lifecycle commands so they take the common-directory lock. Raw Git mutation is outside this route. Workers may edit files in their own checkout concurrently; each owner ID is bound to one checkout. The helper does not assess tests or review, and it does not push, merge a protected branch, or release the existing Ship lease.

## Approved existing-checkout adoption

For an explicitly approved migration of an existing coordinator checkout, `adopt` registers its actual identity without switching branches, staging files, or changing bytes. It is not an `implement-spec` invocation and grants no worker creation, merge, push, or release authority. Obtain the expected state digest from `matt_adoption.checkout_state(Path(ROOT))["sha256"]` under the project's read-only Git safeguards. That digest includes HEAD, branch, status, staged/worktree diffs and changed file identities; it is not just a status-list hash.

```sh
python3 scripts/matt_git.py adopt --checkout ROOT --owner COORD --run-id RUN --integration EXISTING_BRANCH --expected-common EXACT_COMMON_DIR --expected-head EXACT_HEAD --expected-state-sha256 REVIEWED_STATE --approval-ref ACTUAL_USER_MESSAGE_REF --allow-path exact/file1 --allow-path exact/file2
```

Adoption takes the common lock, requires a nonprotected existing branch, exact HEAD/common directory/state, a literal path allowlist covering every changed path, and no foreign active run or writer lease. It records truthful approval and creation provenance. An exact retry is idempotent only while the original state still matches. Never fabricate a registry, clean/stash accepted edits to satisfy `start`, or use adoption to take a foreign checkout.

Acquire the coordinator's checkout-bound writer lease after adoption. For an adopted run with that lease present, pass the exact `--lease-token`, `--lease-task`, and `--lease-active-task` to `run`; owner and checkout must also match. Do not log the token. Adopted runs admit only literal, explicitly allowlisted `add` paths and ordinary `commit -m`; broad staging, foreign changes and unregistered HEAD drift are refused. Release the lease through its own helper. `close` closes only the run record, not Stage 3 or any release.

Every command emits one schema-1 JSON receipt. Failures use a nonzero exit and an issue code; setup failures list any newly created branch or checkout requiring inspection. Records remain in the repository Git common directory under `matt-runs/` after `close`. Ticket branches remain for inspection after worktree removal.

If `remove` reports `RECORD_WRITE_FAILED` after Git removed the worktree, restore record write access and retry the same `remove` command. The retry repairs the record only after verifying the registered path and worktree are absent, the ticket branch still points at the ready commit, and that commit is integrated. An occupied path or changed branch remains untouched.

Run fixture tests with `python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v`. They create and remove disposable repositories under `tests/`.

If final review finds an in-scope fix after a worker is marked ready, create a fresh owned review-fix worker from the integration revision under the same approved scope. Do not reopen or edit the frozen ready worker.
