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

Every command emits one schema-1 JSON receipt. Failures use a nonzero exit and an issue code; setup failures list any newly created branch or checkout requiring inspection. Records remain in the repository Git common directory under `matt-runs/` after `close`. Ticket branches remain for inspection after worktree removal.

If `remove` reports `RECORD_WRITE_FAILED` after Git removed the worktree, restore record write access and retry the same `remove` command. The retry repairs the record only after verifying the registered path and worktree are absent, the ticket branch still points at the ready commit, and that commit is integrated. An occupied path or changed branch remains untouched.

Run fixture tests with `python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v`. They create and remove disposable repositories under `tests/`.

If final review finds an in-scope fix after a worker is marked ready, create a fresh owned review-fix worker from the integration revision under the same approved scope. Do not reopen or edit the frozen ready worker.
