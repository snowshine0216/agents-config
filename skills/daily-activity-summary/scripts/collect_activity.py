#!/usr/bin/env python3
"""Collect raw evidence for an action-and-value daily activity summary."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from datetime import date, datetime


SKIP_DIRS = {
    ".git",
    ".idea",
    ".next",
    ".pytest_cache",
    ".ruff_cache",
    ".venv",
    "__pycache__",
    "build",
    "dist",
    "node_modules",
    "target",
    "venv",
}
SKIP_FILES = {".DS_Store"}

DEFAULT_EXTRA_DIR = Path.home() / "Documents" / "Repository" / "qa-skills" / "output"


def run(args: list[str], cwd: Path, timeout: int = 30) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        cwd=cwd,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        check=False,
    )


def repositories(root: Path) -> list[Path]:
    found: list[Path] = []
    for current, dirs, _files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        current_path = Path(current)
        if (current_path / ".git").is_dir():
            found.append(current_path)
            dirs[:] = []
    return sorted(found)


def parse_status(raw: bytes) -> list[tuple[str, str]]:
    entries = raw.split(b"\0")
    result: list[tuple[str, str]] = []
    index = 0
    while index < len(entries):
        entry = entries[index]
        index += 1
        if not entry:
            continue
        text = entry.decode("utf-8", errors="replace")
        state, path = text[:2], text[3:]
        result.append((state, path))
        if "R" in state or "C" in state:
            index += 1  # porcelain -z includes the second rename/copy path
    return result


def newest_mtime(path: Path) -> float | None:
    try:
        if path.is_file() or path.is_symlink():
            return path.stat().st_mtime
        if path.is_dir():
            values = [
                item.stat().st_mtime
                for item in path.rglob("*")
                if item.is_file() and not any(part in SKIP_DIRS for part in item.parts)
            ]
            return max(values) if values else path.stat().st_mtime
    except (OSError, PermissionError):
        return None
    return None


def files_modified_on(path: Path, start: datetime, end: datetime) -> list[tuple[datetime, Path]]:
    """Return non-generated files in *path* whose mtime falls on the target day."""
    result: list[tuple[datetime, Path]] = []
    try:
        for current, dirs, files in os.walk(path):
            dirs[:] = [directory for directory in dirs if directory not in SKIP_DIRS]
            current_path = Path(current)
            for filename in files:
                if filename in SKIP_FILES:
                    continue
                item = current_path / filename
                try:
                    changed = datetime.fromtimestamp(item.stat().st_mtime).astimezone()
                except (OSError, PermissionError):
                    continue
                if start <= changed <= end:
                    result.append((changed, item))
    except (OSError, PermissionError):
        return []
    return sorted(result, key=lambda entry: entry[0])


def github_slug(remote: str) -> str | None:
    remote = remote.strip()
    if "github.com:" in remote:
        slug = remote.split("github.com:", 1)[1]
    elif "github.com/" in remote:
        slug = remote.split("github.com/", 1)[1]
    else:
        return None
    return slug.removesuffix(".git").strip("/") or None


def print_prs(repo: Path, day: str) -> None:
    if not shutil.which("gh"):
        print("PRS unavailable: gh CLI not installed")
        return
    remote = run(["git", "remote", "get-url", "origin"], repo)
    slug = github_slug(remote.stdout)
    if not slug:
        print("PRS unavailable: origin is not a GitHub repository")
        return
    fields = "number,title,state,createdAt,updatedAt,mergedAt,headRefName,url"
    result = run(
        [
            "gh",
            "pr",
            "list",
            "--repo",
            slug,
            "--state",
            "all",
            "--search",
            f"updated:>={day} author:@me",
            "--limit",
            "50",
            "--json",
            fields,
        ],
        repo,
    )
    if result.returncode != 0:
        message = result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "lookup failed"
        print(f"PRS unavailable: {message}")
        return
    try:
        prs = json.loads(result.stdout)
    except json.JSONDecodeError:
        print("PRS unavailable: invalid gh response")
        return
    if not prs:
        print("PRS none updated by authenticated user")
        return
    print("PRS")
    for pr in prs:
        merged = f" merged={pr['mergedAt']}" if pr.get("mergedAt") else ""
        print(f"  #{pr['number']} {pr['state']}{merged} {pr['title']} {pr['url']}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--date", default=date.today().isoformat())
    parser.add_argument("--skip-prs", action="store_true")
    parser.add_argument(
        "--extra-dir",
        type=Path,
        action="append",
        default=[DEFAULT_EXTRA_DIR],
        help="Additional non-Git directory to inspect for files modified on the target date.",
    )
    args = parser.parse_args()

    root = args.root.expanduser().resolve()
    try:
        target_day = date.fromisoformat(args.date)
    except ValueError as exc:
        parser.error(str(exc))
    start = datetime.combine(target_day, datetime.min.time()).astimezone()
    end = datetime.combine(target_day, datetime.max.time()).astimezone()

    print(f"ROOT {root}")
    print(f"DATE {target_day.isoformat()}")
    print(f"TIMEZONE {start.tzinfo}")
    print(f"CUTOFF {datetime.now().astimezone().isoformat(timespec='seconds')}")

    repos = repositories(root)
    print(f"REPOSITORIES {len(repos)}")
    for repo in repos:
        since = f"{target_day.isoformat()} 00:00:00"
        log = run(
            [
                "git",
                "log",
                "--all",
                f"--since={since}",
                "--date=iso-local",
                "--pretty=format:%H|%ad|%an|%ae|%s",
            ],
            repo,
        )
        raw_status = subprocess.run(
            ["git", "status", "--porcelain=v1", "-z"],
            cwd=repo,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        status = parse_status(raw_status.stdout)
        today_dirty: list[tuple[str, str, str]] = []
        stale_count = 0
        for state, relative in status:
            mtime = newest_mtime(repo / relative)
            if mtime is None:
                stale_count += 1
                continue
            changed = datetime.fromtimestamp(mtime).astimezone()
            if start <= changed <= end:
                today_dirty.append((state, changed.isoformat(timespec="seconds"), relative))
            else:
                stale_count += 1

        if not log.stdout.strip() and not today_dirty:
            continue
        print(f"\nREPO {repo.relative_to(root) if repo != root else '.'}")
        branch = run(["git", "branch", "--show-current"], repo).stdout.strip()
        print(f"BRANCH {branch or '(detached)'}")
        if log.stdout.strip():
            print("COMMITS")
            for line in log.stdout.splitlines():
                print(f"  {line}")
        if today_dirty:
            print("TODAY_DIRTY")
            for state, changed, relative in sorted(today_dirty, key=lambda item: item[1]):
                print(f"  {state}|{changed}|{relative}")
            for label, diff_args in (
                ("UNSTAGED_STAT", ["git", "diff", "--stat"]),
                ("STAGED_STAT", ["git", "diff", "--cached", "--stat"]),
            ):
                diff = run(diff_args, repo)
                if diff.stdout.strip():
                    print(label)
                    for line in diff.stdout.splitlines():
                        print(f"  {line}")
        if stale_count:
            print(f"STALE_DIRTY_EXCLUDED {stale_count}")
        if not args.skip_prs:
            print_prs(repo, target_day.isoformat())

    for extra_dir in args.extra_dir:
        extra_dir = extra_dir.expanduser().resolve()
        if not extra_dir.is_dir():
            continue
        updated_files = files_modified_on(extra_dir, start, end)
        if not updated_files:
            continue
        print(f"\nEXTRA_DIRECTORY {extra_dir}")
        print("TODAY_FILES")
        for changed, item in updated_files:
            print(f"  {changed.isoformat(timespec='seconds')}|{item.relative_to(extra_dir)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
