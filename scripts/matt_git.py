"""Owned, serialized Git operations for temporary Matt ticket worktrees."""

import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
from datetime import datetime, timezone

from matt_ownership import (Issue, clean, current_branch, git, identity,
                            load_record, matching_run, matching_worker,
                            reject_foreign_runs, save_record,
                            valid_id, valid_new_branch)


@contextmanager
def operation_lock(common):
    lock_path = common / "matt-git-operation.lock"
    if lock_path.is_symlink():
        raise Issue("UNSAFE_LOCK_PATH")
    descriptor = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX)
        yield
    finally:
        fcntl.flock(descriptor, fcntl.LOCK_UN)
        os.close(descriptor)


def ready_record(args, checkout, common):
    reject_foreign_runs(common, args.run_id)
    record = matching_run(load_record(common, args.run_id), checkout, common,
                          args.owner, args.run_id)
    if record["state"] != "active":
        raise Issue("RUN_CLOSED")
    if current_branch(checkout) != record["integration"]:
        raise Issue("BRANCH_MISMATCH")
    return record


def setup_leftovers(checkout, branch, path=None):
    leftovers = []
    probe = subprocess.run(["git", "-C", str(checkout), "show-ref", "--verify",
                            "--quiet", "refs/heads/" + branch], capture_output=True)
    if probe.returncode == 0:
        leftovers.append({"branch": branch})
    if path is not None and path.exists():
        leftovers.append({"checkout": str(path)})
    return leftovers


def reject_nested_worktree(checkout, path):
    listing = git(checkout, "worktree", "list", "--porcelain")
    for line in listing.splitlines():
        if line.startswith("worktree "):
            existing = Path(line[len("worktree "):]).resolve()
            if path == existing or existing in path.parents:
                raise Issue("UNSAFE_PATH")


def start(args, checkout, common):
    valid_new_branch(checkout, args.integration)
    if args.base.startswith("-"):
        raise Issue("INVALID_BASE")
    lease = common / "qa-writer-lease"
    if lease.exists() or lease.is_symlink():
        raise Issue("FOREIGN_WRITER_LEASE")
    reject_foreign_runs(common, args.run_id)
    prior = load_record(common, args.run_id)
    if prior:
        matching_run(prior, checkout, common, args.owner, args.run_id)
        if prior["integration"] == args.integration and prior["state"] == "active":
            if current_branch(checkout) == args.integration:
                return {"status": "ready", "integration": args.integration}
        raise Issue("EXISTING_RUN")
    clean(checkout)
    if git(checkout, "branch", "--list", args.integration):
        raise Issue("EXISTING_BRANCH")
    base_commit = git(checkout, "rev-parse", "--verify", "--end-of-options",
                      args.base + "^{commit}")
    try:
        git(checkout, "switch", "-c", args.integration, base_commit)
    except Issue:
        raise Issue("SETUP_FAILED", setup_leftovers(checkout, args.integration))
    record = {"schema": 1, "run_id": args.run_id, "owner": args.owner,
              "checkout": str(checkout), "common": str(common),
              "integration": args.integration, "state": "active", "workers": {}}
    try:
        save_record(common, args.run_id, record)
    except (OSError, Issue):
        raise Issue("RECORD_WRITE_FAILED", [{"branch": args.integration,
                                             "checkout": str(checkout)}])
    return {"status": "ready", "integration": args.integration}


def create(args, checkout, common):
    record = ready_record(args, checkout, common)
    valid_id(args.ticket)
    valid_id(args.worker_owner)
    if args.worker_owner == args.owner or any(
            w["owner"] == args.worker_owner for w in record["workers"].values()):
        raise Issue("DUPLICATE_OWNER")
    valid_new_branch(checkout, args.branch)
    literal_path = Path(args.path).expanduser()
    if os.path.lexists(literal_path):
        raise Issue("EXISTING_PATH")
    path = literal_path.resolve()
    if os.path.lexists(path):
        raise Issue("EXISTING_PATH")
    if path == common or common in path.parents or path == checkout or checkout in path.parents:
        raise Issue("UNSAFE_PATH")
    reject_nested_worktree(checkout, path)
    if args.ticket in record["workers"]:
        raise Issue("EXISTING_WORKER")
    if any(w["checkout"] == str(path) or w["branch"] == args.branch
           for w in record["workers"].values()):
        raise Issue("EXISTING_WORKER")
    if git(checkout, "branch", "--list", args.branch):
        raise Issue("EXISTING_BRANCH")
    clean(checkout)
    try:
        git(checkout, "worktree", "add", "-b", args.branch, str(path),
            record["integration"])
    except Issue:
        raise Issue("SETUP_FAILED", setup_leftovers(checkout, args.branch, path))
    worker = {"ticket": args.ticket, "owner": args.worker_owner,
              "run_id": args.run_id, "branch": args.branch,
              "checkout": str(path), "common": str(common),
              "created_at": datetime.now(timezone.utc).isoformat(),
              "state": "working"}
    record["workers"][args.ticket] = worker
    try:
        save_record(common, args.run_id, record)
    except (OSError, Issue):
        raise Issue("RECORD_WRITE_FAILED", [{"branch": args.branch,
                                             "checkout": str(path)}])
    return {"status": "working", "ticket": args.ticket,
            "checkout": str(path), "branch": args.branch}


def command_parts(raw):
    if raw[:2] == ["--", "git"]:
        return raw[2:]
    raise Issue("INVALID_COMMAND")


def allowed_command(parts, role, record, worker=None):
    if not parts:
        raise Issue("INVALID_COMMAND")
    command, *args = parts
    if command == "add":
        if not args or any(value.startswith("-") and value not in
                           {"-A", "--all", "-u", "--update", "--"}
                           for value in args):
            raise Issue("FORBIDDEN_ARGUMENT")
        return
    if command == "commit":
        if len(args) != 2 or args[0] not in ("-m", "--message") or not args[1]:
            raise Issue("FORBIDDEN_ARGUMENT")
        return
    if command != "merge":
        raise Issue("FORBIDDEN_COMMAND")
    options = {"--no-ff", "--ff-only", "--no-edit"}
    if not args or any(arg not in options for arg in args[:-1]):
        raise Issue("FORBIDDEN_ARGUMENT")
    target = args[-1]
    if role == "worker":
        if target != record["integration"]:
            raise Issue("FORBIDDEN_MERGE")
        return
    for candidate in record["workers"].values():
        if candidate["state"] != "ready":
            continue
        if target == candidate["commit"]:
            return
        if target == candidate["branch"] and git(record["checkout"], "rev-parse",
                                                  "refs/heads/" + target) == candidate["commit"]:
            return
    raise Issue("FORBIDDEN_MERGE")


def run(args, checkout, common):
    reject_foreign_runs(common, args.run_id)
    record = load_record(common, args.run_id)
    if not record or record.get("common") != str(common):
        raise Issue("OWNERSHIP_MISMATCH")
    if record["state"] != "active":
        raise Issue("RUN_CLOSED")
    role, worker = "coordinator", None
    if str(checkout) == record["checkout"]:
        matching_run(record, checkout, common, args.owner, args.run_id)
        expected = record["integration"]
    else:
        worker = matching_worker(record, checkout, common, args.owner)
        if worker["run_id"] != args.run_id or worker["state"] != "working":
            raise Issue("WORKER_NOT_WORKING")
        role, expected = "worker", worker["branch"]
    if current_branch(checkout) != expected:
        raise Issue("BRANCH_MISMATCH")
    parts = command_parts(args.git_args)
    allowed_command(parts, role, record, worker)
    git(checkout, *parts)
    return {"status": "ran", "command": parts[0]}


def finish(args, checkout, common):
    reject_foreign_runs(common, args.run_id)
    record = load_record(common, args.run_id)
    if not record or record.get("common") != str(common) or record["state"] != "active":
        raise Issue("OWNERSHIP_MISMATCH")
    worker = matching_worker(record, checkout, common, args.owner)
    if worker["run_id"] != args.run_id or current_branch(checkout) != worker["branch"]:
        raise Issue("BRANCH_MISMATCH")
    clean(checkout)
    head = git(checkout, "rev-parse", "HEAD")
    if worker["state"] == "ready" and worker["commit"] == head:
        return {"status": "ready", "commit": head}
    if worker["state"] != "working":
        raise Issue("WORKER_NOT_WORKING")
    worker.update(state="ready", commit=head)
    save_record(common, args.run_id, record)
    return {"status": "ready", "commit": head}


def require_integrated(checkout, commit):
    ancestor = subprocess.run(["git", "-C", str(checkout), "merge-base",
                               "--is-ancestor", commit, "HEAD"],
                              capture_output=True)
    if ancestor.returncode != 0:
        raise Issue("UNMERGED_WORKER")


def require_unattached_worktree(checkout, worker):
    listing = git(checkout, "worktree", "list", "--porcelain")
    for block in listing.split("\n\n"):
        lines = block.splitlines()
        paths = [Path(line[9:]).resolve() for line in lines
                 if line.startswith("worktree ")]
        branch = "branch refs/heads/" + worker["branch"]
        if Path(worker["checkout"]) in paths or branch in lines:
            raise Issue("WORKTREE_DRIFT")


def require_ready_branch(checkout, worker):
    tip = git(checkout, "rev-parse", "refs/heads/" + worker["branch"])
    if tip != worker["commit"]:
        raise Issue("WORKTREE_DRIFT")


def remove(args, checkout, common):
    record = ready_record(args, checkout, common)
    path = Path(args.path).expanduser().resolve()
    workers = [w for w in record["workers"].values() if w["checkout"] == str(path)]
    if len(workers) != 1:
        raise Issue("UNKNOWN_WORKER")
    worker = workers[0]
    present = os.path.lexists(path)
    if worker["state"] == "removed":
        if present:
            raise Issue("WORKTREE_DRIFT")
        return {"status": "removed", "checkout": str(path)}
    if worker["state"] != "ready":
        raise Issue("WORKER_NOT_READY")
    require_ready_branch(checkout, worker)
    require_integrated(checkout, worker["commit"])
    if present:
        actual, actual_common = identity(path)
        if (actual, actual_common) != (path, common):
            raise Issue("OWNERSHIP_MISMATCH")
        if current_branch(path) != worker["branch"] or git(path, "rev-parse", "HEAD") != worker["commit"]:
            raise Issue("WORKTREE_DRIFT")
        clean(path)
        git(checkout, "worktree", "remove", str(path))
    else:
        require_unattached_worktree(checkout, worker)
    worker["state"] = "removed"
    try:
        save_record(common, args.run_id, record)
    except OSError:
        raise Issue("RECORD_WRITE_FAILED", [{"branch": worker["branch"],
                                             "checkout": str(path), "removed": True}])
    return {"status": "removed", "checkout": str(path)}


def close(args, checkout, common):
    reject_foreign_runs(common, args.run_id)
    record = matching_run(load_record(common, args.run_id), checkout, common,
                          args.owner, args.run_id)
    if current_branch(checkout) != record["integration"]:
        raise Issue("BRANCH_MISMATCH")
    if record["state"] == "closed":
        return {"status": "closed"}
    if any(w["state"] != "removed" for w in record["workers"].values()):
        raise Issue("OUTSTANDING_WORKER")
    record["state"] = "closed"
    save_record(common, args.run_id, record)
    return {"status": "closed"}


class ReceiptParser(argparse.ArgumentParser):
    def error(self, message):
        raise Issue("INVALID_ARGUMENT")


def parser():
    result = ReceiptParser()
    actions = result.add_subparsers(dest="action", required=True)
    for name in ("start", "create", "run", "finish", "remove", "close"):
        command = actions.add_parser(name)
        for flag in ("checkout", "owner", "run-id"):
            command.add_argument("--" + flag, required=True)
        if name == "start":
            command.add_argument("--integration", required=True)
            command.add_argument("--base", required=True)
        if name == "create":
            for flag in ("ticket", "worker-owner", "branch", "path"):
                command.add_argument("--" + flag, required=True)
        if name == "remove":
            command.add_argument("--path", required=True)
        if name == "run":
            command.add_argument("git_args", nargs=argparse.REMAINDER)
    return result


def main():
    try:
        args = parser().parse_args()
        valid_id(args.owner)
        valid_id(args.run_id)
        checkout, common = identity(args.checkout)
        with operation_lock(common):
            receipt = globals()[args.action](args, checkout, common)
        print(json.dumps({"schema": 1, "ok": True, **receipt}, sort_keys=True))
        return 0
    except Issue as issue:
        print(json.dumps({"schema": 1, "ok": False, "code": issue.code,
                          "leftovers": issue.leftovers}, sort_keys=True))
        return 1
    except (KeyError, TypeError, AttributeError):
        print(json.dumps({"schema": 1, "ok": False, "code": "INVALID_RECORD",
                          "leftovers": []}))
        return 1
    except OSError:
        print(json.dumps({"schema": 1, "ok": False, "code": "IO_FAILED",
                          "leftovers": []}))
        return 1


if __name__ == "__main__":
    sys.exit(main())
