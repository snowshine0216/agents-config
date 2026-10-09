# Task 3 implementation report (2026-10-09)

Implemented the owned temporary-worktree Git wrapper in this isolated draft. The source repository and its Git index/config were read-only throughout; fixture commits occurred only in disposable repositories under this draft's `tests/` directory. No source commit, push, protected merge, or legacy Ship lease action occurred.

## Files

- `scripts/matt_git.py`: CLI receipts, common-directory `flock`, lifecycle commands, and allowlisted `git -C` operations.
- `scripts/matt_ownership.py`: Git checkout identity, branch/ID validation, clean checks, durable per-run records, and ownership matching.
- `tests/test_matt_git.py`: subprocess CLI fixtures using real Git repositories/worktrees.
- `usage.md`: operator command sequence and route boundaries.

## RED/GREEN evidence

- Initial RED: `python3 -m unittest discover -s tests -v` returned exit 1: 3 failing tests because `scripts/matt_git.py` did not exist. This preceded production code.
- A later regression RED returned exit 1: 1 test found a dangling remote default symbolic ref that `for-each-ref` alone missed. The branch guard now checks configured/loose remote `HEAD` symrefs as well.
- Initial GREEN: `python3 -m unittest discover -s tests -v` returned exit 0: 10 tests passed in 9.730 seconds.
- Syntax verification: `python3 -m py_compile scripts/matt_git.py scripts/matt_ownership.py tests/test_matt_git.py` returned exit 0.

The tests assert literal source bytes, recorded commits, branch and checkout identity, worktree inventory, exact cleanup, unchanged unrelated worktrees, denial receipts, and setup leftovers. Two independent worker source files are written concurrently. Two wrapper commits run concurrently against a shared atomic-marker pre-commit hook; both pass because the common-directory lock keeps the hooks from overlapping.

## Fixture inventory and cleanup

Each test owns a `TemporaryDirectory(prefix="matt-git-fixture-", dir=tests/)` containing its repository and worktrees. The lifecycle test explicitly removes all three owned worktrees, checks that only the coordinator checkout remains, and confirms ticket branches remain for inspection before the fixture is deleted. `find tests -maxdepth 1 -name 'matt-git-fixture-*' -print` returned no paths after the final run. There are no persistent project worktrees from this implementation.

## Self-review

- Start refuses a foreign writer lease or active run, dirty checkout, existing/protected integration ref, and unsafe base option. It pins the base to a verified commit before switching and records coordinator identity.
- Create refuses duplicate worker owners, ticket/branch/path reuse, paths inside the Git common directory or any existing worktree, and unowned records. Failed setup receipts identify any branch/worktree left for exact recovery.
- Run accepts only the exact `-- git ...` form and allowlisted add/commit/merge arguments. Worker merge targets the run integration branch; coordinator merge targets a ready worker branch at its recorded commit or that exact commit. All Git mutation commands use the canonical checkout with no shell.
- Finish blocks further worker mutations. Remove checks clean state, branch, recorded HEAD, and ancestry before non-forced removal. Close requires every owned worker removed and preserves manifests/branches. Exact unchanged finish/remove/close retries are idempotent.
- Owner IDs and records guard accidental concurrency rather than authenticating OS users. Raw Git mutation can bypass the wrapper; `usage.md` states that the approved route uses the wrapper. The helper does not assert test or review quality.

## Independent review fixes

- Review RED: `python3 -m unittest discover -s tests -v` returned exit 1 with exactly three new failing fixtures: nested remote default `release/2026` was accepted, a broken symlink path was accepted by `create`, and `remove` retry returned `UNKNOWN_CHECKOUT` after Git removal succeeded but record writing failed.
- Focused GREEN: `python3 -m unittest discover -s tests -k nested_remote -v`, `-k broken_symlink -v`, and `-k remove_retries -v` each returned exit 0 after their respective fixes.
- Final GREEN: `python3 -m unittest discover -s tests -v` returned exit 0: 13 tests passed in 10.764 seconds. `python3 -m py_compile scripts/matt_git.py scripts/matt_ownership.py tests/test_matt_git.py` returned exit 0.
- Final inventory: `find tests -maxdepth 1 -name 'matt-git-fixture-*' -print` returned no paths. Only the five draft files listed above remain; no fixture repository or worktree remains.

The remote guard now removes the complete `refs/remotes/<remote>/` prefix from each symbolic target, preserving slashes in the branch name. `create` checks the literal requested path with `lexists` before canonicalizing it, then checks the canonical path too. `remove` repairs a ready record only when the exact registered checkout is absent, Git has no worktree at that path or attached to the ticket branch, the branch tip still equals the ready commit, and that commit is an ancestor of integration HEAD. The recovery test verifies an occupied path, a foreign worktree using the branch, branch drift, and lost integration ancestry all refuse without removing foreign content. It then restores exact state, retries removal, and closes the run. No force cleanup was added.
