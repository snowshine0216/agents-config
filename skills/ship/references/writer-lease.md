# Writer lease

Ship and its coordinator share one repo-wide lease at
`$(git rev-parse --git-common-dir)/qa-writer-lease`. The bundled helper acquires that directory
atomically and binds regular `owner`, `task`, and `checkout` files compatible with the workspace
protocol plus a unique `token` and `active-task`. An existing foreign, incomplete, or mismatched
lease blocks mutation. An exact legacy three-file lease held by the same owner/task/checkout may
be upgraded atomically; stale-looking ownership is still ownership.

## Acquire and retain

Resolve `SHIP_SKILL_ROOT` to the absolute installed directory containing this skill's `SKILL.md`.
Set `WRITER_OWNER`, `WRITER_TASK`, and `WRITER_ACTIVE_TASK` to the current root/orchestrator and
approved task identities. Empty values block acquisition.

```bash
set -euo pipefail
test -f "$SHIP_SKILL_ROOT/scripts/writer_lease.py"
WRITER_CHECKOUT=$(git rev-parse --show-toplevel)
read -r WRITER_TOKEN WRITER_LEASE_ROLE < <(python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" acquire \
  --checkout "$WRITER_CHECKOUT" --owner "$WRITER_OWNER" --task "$WRITER_TASK" \
  --active-task "$WRITER_ACTIVE_TASK" --format values)
test -n "$WRITER_TOKEN"
case "$WRITER_LEASE_ROLE" in owner|upgrader) ;; *) exit 1 ;; esac
```

Run this before the first fetch, write, index, branch, or remote operation. Retain these exact
values for the whole workflow. Acquisition cleans up every file it created when it fails; a
pre-existing lease remains untouched.

Fresh acquisition returns `owner`. Upgrading an exact parent-granted three-file lease returns
`upgrader`; the helper later removes only its token/active-task/provenance additions and restores
the untouched parent lease. When the same root session invokes nested Ship work, pass
the retained variables into that nested workflow, set its local `WRITER_LEASE_ROLE=borrowed`, and
guard them. A borrowed workflow does not reacquire, replace, or release the caller's complete lease.
A caller without the exact retained token treats every complete lease as foreign. Never share this checkout-bound token across Matt `implement-spec` worker worktrees; their separate ownership and serialized Git/ref protocol is documented in [skill routing](../../../docs/agents/skill-routing.md) and the separately delivered `scripts/matt_git.py` helper.

## Guard a boundary

After reviewing the exact branch, `HEAD`, index, tracked worktree bytes, untracked paths/bytes,
and active task, capture their framed repository-state SHA-256. Invoke the guard immediately before
the named mutation; a nonzero guard ends the workflow, so no mutation instruction follows it.

```bash
WRITER_STATUS_SHA256=$(python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" status \
  --checkout "$WRITER_CHECKOUT" --format value)
python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" guard --boundary "$WRITER_BOUNDARY" \
  --checkout "$WRITER_CHECKOUT" --owner "$WRITER_OWNER" --task "$WRITER_TASK" \
  --active-task "$WRITER_ACTIVE_TASK" --token "$WRITER_TOKEN" \
  --expected-status-sha256 "$WRITER_STATUS_SHA256"
```

Use `commit`, `push`, `pr`, `merge`, `switch`, or `post-switch` as `WRITER_BOUNDARY`. Capture a new
reviewed state digest for each boundary; never reuse an earlier digest after any operation.

## Release on every terminal path

The workflow whose role is `owner` or `upgrader` invokes the helper on success, blocked exits,
handled failures, and terminal stops before returning control. `owner` expects `released`;
`upgrader` expects `returned` with the parent three-file lease restored. A `borrowed` workflow
returns ownership to its caller without invoking release. Use the exact token and retained
identities; the helper refuses a mismatch. A release failure is itself the terminal blocker and
must be reported without deleting or stealing the lease.

```bash
if [ "$WRITER_LEASE_ROLE" != borrowed ]; then
  WRITER_RELEASE_STATUS=$(python3 "$SHIP_SKILL_ROOT/scripts/writer_lease.py" release \
    --checkout "$WRITER_CHECKOUT" --owner "$WRITER_OWNER" --task "$WRITER_TASK" \
    --active-task "$WRITER_ACTIVE_TASK" --token "$WRITER_TOKEN" --format value)
  case "$WRITER_LEASE_ROLE:$WRITER_RELEASE_STATUS" in
    owner:released|upgrader:returned) ;;
    *) exit 1 ;;
  esac
fi
```
