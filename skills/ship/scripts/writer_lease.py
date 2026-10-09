#!/usr/bin/env python3
"""Acquire and verify the checkout-bound writer lease used by Ship and its coordinator."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import stat
import subprocess
import sys


BOUNDARIES = ("commit", "push", "pr", "merge", "switch", "post-switch")
IDENTITY_FILES = ("owner", "task", "checkout", "token", "active-task")
LEASE_FILES = (*IDENTITY_FILES, "provenance")


def nonempty(value: str) -> str:
    if not value.strip():
        raise argparse.ArgumentTypeError("value must be nonempty")
    return value


def git(checkout: Path, *args: str, allow_failure: bool = False) -> bytes:
    result = subprocess.run(
        ["git", "-C", str(checkout), *args],
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode and not allow_failure:
        raise RuntimeError(result.stderr.decode("utf-8", errors="replace").strip())
    return result.stdout


def identities(checkout_arg: str) -> tuple[Path, Path]:
    checkout = Path(checkout_arg).resolve(strict=True)
    root = Path(git(checkout, "rev-parse", "--show-toplevel").decode().strip()).resolve()
    if checkout != root:
        raise RuntimeError("checkout must be the repository root")
    common_value = git(root, "rev-parse", "--git-common-dir").decode().strip()
    common = Path(common_value)
    if not common.is_absolute():
        common = root / common
    return root, common.resolve()


def frame(digest: object, label: str, value: bytes) -> None:
    label_bytes = label.encode("utf-8")
    digest.update(len(label_bytes).to_bytes(4, "big"))
    digest.update(label_bytes)
    digest.update(len(value).to_bytes(8, "big"))
    digest.update(value)


def untracked_state(checkout: Path) -> bytes:
    result = hashlib.sha256()
    raw_paths = git(checkout, "ls-files", "--others", "--exclude-standard", "-z")
    for raw_path in sorted(path_value for path_value in raw_paths.split(b"\0") if path_value):
        relative = os.fsdecode(raw_path)
        candidate = checkout / relative
        mode = os.lstat(candidate).st_mode
        frame(result, "path", raw_path)
        frame(result, "mode", str(stat.S_IFMT(mode)).encode())
        if stat.S_ISLNK(mode):
            frame(result, "symlink", os.fsencode(os.readlink(candidate)))
        elif stat.S_ISREG(mode):
            content = hashlib.sha256()
            with candidate.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    content.update(chunk)
            frame(result, "file", content.digest())
        else:
            raise RuntimeError(f"unsupported untracked path type: {relative}")
    return result.digest()


def status_sha256(checkout: Path) -> str:
    digest = hashlib.sha256()
    values = (
        ("head", git(checkout, "rev-parse", "--verify", "HEAD")),
        ("branch", git(checkout, "symbolic-ref", "-q", "--short", "HEAD", allow_failure=True)),
        ("status", git(checkout, "status", "--porcelain=v2", "--untracked-files=all", "-z")),
        ("index", git(checkout, "diff", "--cached", "--binary", "--no-ext-diff", "--full-index")),
        ("worktree", git(checkout, "diff", "--binary", "--no-ext-diff", "--full-index")),
        ("untracked", untracked_state(checkout)),
    )
    for label, value in values:
        frame(digest, label, value)
    return digest.hexdigest()


def lease_path(common: Path) -> Path:
    return common / "qa-writer-lease"


def read_regular_text(path: Path) -> str:
    mode = os.lstat(path).st_mode
    if not stat.S_ISREG(mode) or stat.S_ISLNK(mode):
        raise RuntimeError(f"writer lease field is not a regular file: {path.name}")
    value = path.read_text(encoding="utf-8").strip()
    if not value:
        raise RuntimeError(f"writer lease field is empty: {path.name}")
    return value


def read_lease(directory: Path) -> dict[str, str]:
    mode = os.lstat(directory).st_mode
    if not stat.S_ISDIR(mode) or stat.S_ISLNK(mode):
        raise RuntimeError("writer lease directory is not a real directory")
    if set(os.listdir(directory)) != set(LEASE_FILES):
        raise RuntimeError("writer lease metadata is incomplete or foreign")
    value = {name: read_regular_text(directory / name) for name in LEASE_FILES}
    if value["provenance"] not in ("created", "legacy-upgrade"):
        raise RuntimeError("writer lease provenance is invalid")
    return value


def expected(args: argparse.Namespace, checkout: Path) -> dict[str, str]:
    return {
        "owner": args.owner,
        "task": args.task,
        "checkout": str(checkout),
        "token": args.token,
        "active-task": args.active_task,
    }


def identity(value: dict[str, str]) -> dict[str, str]:
    return {name: value[name] for name in IDENTITY_FILES}


def write_exclusive(path: Path, value: str) -> None:
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW
    descriptor = os.open(path, flags, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
        stream.write(f"{value}\n")
        stream.flush()
        os.fsync(stream.fileno())


def acquire(args: argparse.Namespace) -> dict[str, str]:
    checkout, common = identities(args.checkout)
    directory = lease_path(common)
    token = secrets.token_hex(24)
    legacy = {"owner": args.owner, "task": args.task, "checkout": str(checkout)}
    created_directory = False
    provenance = "created"
    created_files: list[Path] = []
    try:
        try:
            os.mkdir(directory, 0o700)
            created_directory = True
        except FileExistsError:
            provenance = "legacy-upgrade"
            mode = os.lstat(directory).st_mode
            names = set(os.listdir(directory))
            if not stat.S_ISDIR(mode) or stat.S_ISLNK(mode) or names != set(legacy):
                raise RuntimeError("writer lease exists or ownership is unknown")
            actual = {name: read_regular_text(directory / name) for name in legacy}
            if actual != legacy:
                raise RuntimeError("writer lease exists or ownership is unknown")

        values = {**legacy, "token": token, "active-task": args.active_task, "provenance": provenance}
        for name, value in values.items():
            path = directory / name
            if path.exists():
                continue
            write_exclusive(path, value)
            created_files.append(path)
        if read_lease(directory) != values:
            raise RuntimeError("writer lease acquisition mismatch")
    except BaseException:
        for path in reversed(created_files):
            path.unlink(missing_ok=True)
        if created_directory:
            for name in legacy:
                (directory / name).unlink(missing_ok=True)
            directory.rmdir()
        raise
    role = "owner" if provenance == "created" else "upgrader"
    return {**values, "status": "acquired", "leaseRole": role}


def guard(args: argparse.Namespace) -> dict[str, str]:
    checkout, common = identities(args.checkout)
    if identity(read_lease(lease_path(common))) != expected(args, checkout):
        raise RuntimeError("writer lease identity mismatch")
    current_status = status_sha256(checkout)
    if current_status != args.expected_status_sha256:
        raise RuntimeError("repository status drift")
    return {"status": "verified", "boundary": args.boundary, "statusSha256": current_status}


def release(args: argparse.Namespace) -> dict[str, str]:
    checkout, common = identities(args.checkout)
    directory = lease_path(common)
    actual = read_lease(directory)
    if identity(actual) != expected(args, checkout):
        raise RuntimeError("writer lease identity mismatch")
    if actual["provenance"] == "legacy-upgrade":
        for name in ("token", "active-task", "provenance"):
            (directory / name).unlink()
        return {"status": "returned"}
    if actual["provenance"] != "created":
        raise RuntimeError("writer lease provenance is invalid")
    for name in LEASE_FILES:
        (directory / name).unlink()
    directory.rmdir()
    return {"status": "released"}


def parser() -> argparse.ArgumentParser:
    result = argparse.ArgumentParser()
    commands = result.add_subparsers(dest="command", required=True)
    status = commands.add_parser("status")
    status.add_argument("--checkout", required=True)
    status.add_argument("--format", choices=("json", "value", "values"), default="json")
    for name in ("acquire", "guard", "release"):
        command = commands.add_parser(name)
        command.add_argument("--checkout", required=True)
        command.add_argument("--owner", required=True, type=nonempty)
        command.add_argument("--task", required=True, type=nonempty)
        command.add_argument("--active-task", required=True, type=nonempty)
        command.add_argument("--format", choices=("json", "value", "values"), default="json")
        if name != "acquire":
            command.add_argument("--token", required=True, type=nonempty)
        if name == "guard":
            command.add_argument("--expected-status-sha256", required=True)
            command.add_argument("--boundary", required=True, choices=BOUNDARIES)
    return result


def main() -> int:
    args = parser().parse_args()
    try:
        if args.command == "status":
            checkout, _ = identities(args.checkout)
            value = {"statusSha256": status_sha256(checkout)}
        elif args.command == "acquire":
            value = acquire(args)
        elif args.command == "guard":
            value = guard(args)
        else:
            value = release(args)
    except (OSError, RuntimeError, ValueError, json.JSONDecodeError) as error:
        print(str(error), file=sys.stderr)
        return 1
    if args.format == "values" and args.command == "acquire":
        print(f'{value["token"]} {value["leaseRole"]}')
    elif args.format in ("value", "values"):
        field = {"status": "statusSha256", "acquire": "token", "guard": "status", "release": "status"}[args.command]
        print(value[field])
    else:
        print(json.dumps(value, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
