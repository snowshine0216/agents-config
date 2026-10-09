"""Identity and durable ownership records for the Matt Git wrapper."""

import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\Z")
PROTECTED = {"main", "master", "m2021"}


class Issue(Exception):
    def __init__(self, code, leftovers=None):
        super().__init__(code)
        self.code = code
        self.leftovers = leftovers or []


def git(checkout, *args):
    result = subprocess.run(["git", "-C", str(checkout), *args],
                            text=True, capture_output=True)
    if result.returncode:
        raise Issue("GIT_FAILED")
    return result.stdout.strip()


def identity(path):
    checkout = Path(path).expanduser().resolve()
    if not checkout.is_dir():
        raise Issue("UNKNOWN_CHECKOUT")
    try:
        root = Path(git(checkout, "rev-parse", "--show-toplevel")).resolve()
        common_raw = Path(git(checkout, "rev-parse", "--git-common-dir"))
    except Issue:
        raise Issue("UNKNOWN_CHECKOUT")
    if root != checkout:
        raise Issue("CHECKOUT_ROOT_REQUIRED")
    common = (common_raw if common_raw.is_absolute()
              else checkout / common_raw).resolve()
    return checkout, common


def current_branch(checkout):
    try:
        return git(checkout, "symbolic-ref", "--quiet", "--short", "HEAD")
    except Issue:
        raise Issue("BRANCH_MISMATCH")


def clean(checkout):
    if git(checkout, "status", "--porcelain", "--untracked-files=all"):
        raise Issue("DIRTY_CHECKOUT")


def valid_id(value):
    if not ID.fullmatch(value):
        raise Issue("INVALID_ID")
    return value


def valid_new_branch(checkout, branch):
    if branch.startswith("-") or not branch:
        raise Issue("INVALID_BRANCH")
    try:
        checked = git(checkout, "check-ref-format", "--branch", branch)
    except Issue:
        raise Issue("INVALID_BRANCH")
    if checked != branch:
        raise Issue("INVALID_BRANCH")
    if branch in PROTECTED or branch in remote_default_branches(checkout):
        raise Issue("PROTECTED_BRANCH")


def remote_default_branches(checkout):
    _, common = identity(checkout)
    names = set(git(checkout, "remote").splitlines())
    names.update(path.parent.name for path in
                 (common / "refs" / "remotes").glob("*/HEAD"))
    defaults = set()
    for remote in names:
        prefix = "refs/remotes/" + remote + "/"
        try:
            target = git(checkout, "symbolic-ref", "--quiet",
                         prefix + "HEAD")
        except Issue:
            continue
        if target.startswith(prefix):
            defaults.add(target[len(prefix):])
    return defaults


def record_path(common, run_id):
    valid_id(run_id)
    directory = common / "matt-runs"
    if directory.is_symlink():
        raise Issue("UNSAFE_RECORD_PATH")
    return directory / (run_id + ".json")


def load_record(common, run_id):
    path = record_path(common, run_id)
    if path.is_symlink():
        raise Issue("UNSAFE_RECORD_PATH")
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise Issue("INVALID_RECORD")


def save_record(common, run_id, record):
    path = record_path(common, run_id)
    path.parent.mkdir(mode=0o700, exist_ok=True)
    if path.is_symlink():
        raise Issue("UNSAFE_RECORD_PATH")
    descriptor, temporary = tempfile.mkstemp(prefix=".matt-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            json.dump(record, stream, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def reject_foreign_runs(common, run_id):
    directory = common / "matt-runs"
    if not directory.exists():
        return
    if directory.is_symlink():
        raise Issue("UNSAFE_RECORD_PATH")
    for path in directory.glob("*.json"):
        if path.stem == run_id:
            continue
        if path.is_symlink():
            raise Issue("UNSAFE_RECORD_PATH")
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raise Issue("INVALID_RECORD")
        if record.get("state") != "closed":
            raise Issue("FOREIGN_ACTIVE_RUN")


def matching_run(record, checkout, common, owner, run_id):
    if not record or (record.get("run_id"), record.get("owner"),
                      record.get("checkout"), record.get("common")) != (
            run_id, owner, str(checkout), str(common)):
        raise Issue("OWNERSHIP_MISMATCH")
    return record


def matching_worker(record, checkout, common, owner):
    for worker in record["workers"].values():
        if worker["checkout"] == str(checkout):
            if (worker["owner"], worker["common"]) != (owner, str(common)):
                raise Issue("OWNERSHIP_MISMATCH")
            return worker
    raise Issue("UNKNOWN_WORKER")
