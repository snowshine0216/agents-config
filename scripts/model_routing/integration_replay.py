"""Verify mapped commits by replaying their trees in a disposable object store."""

import os
from pathlib import Path
import subprocess
import tempfile


def single_parent(run_git, checkout, commit):
    result = run_git(checkout, "rev-list", "--parents", "-n", "1", commit)
    parts = result.stdout.split()
    return parts[1].decode() if result.returncode == 0 and len(parts) == 2 else None


def isolated_environment(objects):
    path = str(objects)
    if any(character in path for character in "\n\r\0"):
        raise ValueError("unsupported object-store path")
    quoted = '"' + path.replace('\\', '\\\\').replace('"', '\\"') + '"'
    environment = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    return {**environment, "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_ALTERNATE_OBJECT_DIRECTORIES": quoted}


def replay_matches(run_git, checkout, original, integrated):
    base = single_parent(run_git, checkout, original)
    target = single_parent(run_git, checkout, integrated)
    if base is None or target is None:
        return False
    objects = run_git(checkout, "rev-parse", "--path-format=absolute", "--git-path", "objects")
    object_format = run_git(checkout, "rev-parse", "--show-object-format")
    expected = run_git(checkout, "rev-parse", integrated + "^{tree}")
    if objects.returncode or object_format.returncode or expected.returncode:
        return False
    format_name = object_format.stdout.decode().strip()
    if format_name not in {"sha1", "sha256"}:
        return False
    environment = isolated_environment(Path(os.fsdecode(objects.stdout).rstrip('\n')))
    with tempfile.TemporaryDirectory(prefix="matt-mapping-replay-") as directory:
        def command(*arguments):
            return subprocess.run(["git", "-C", directory, *arguments], env=environment,
                                  capture_output=True, check=False)

        initialized = command("init", "--bare", "--quiet", "--template=", "--initial-branch=codex/mapping-replay",
                              "--object-format=" + format_name)
        if initialized.returncode:
            return False
        replay = command("merge-tree", "--write-tree", "--no-messages", "--merge-base", base, target, original)
        return replay.returncode == 0 and replay.stdout.strip() == expected.stdout.strip()
