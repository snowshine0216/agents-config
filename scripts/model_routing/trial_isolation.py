"""Outer OS sandbox for trials without shared cache/config writes or reads."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys


def source_fingerprint(paths):
    entries = {}
    roots = [str(Path(p).resolve()) for p in paths]
    for root in paths:
        root = Path(root).resolve()
        candidates = root.rglob("*") if root.is_dir() else [root]
        for path in candidates:
            if path.is_file() and ".git" not in path.relative_to(root).parts:
                entries[str(path)] = hashlib.sha256(path.read_bytes()).hexdigest()
    return {"sha256": hashlib.sha256(json.dumps(entries, sort_keys=True).encode()).hexdigest(), "files": entries, "roots": roots}


def profile(task_root, shared_paths):
    quoted = lambda path: json.dumps(str(Path(path).resolve()))
    rules = ["(version 1)", "(allow default)", "(deny file-write*)",
             f"(allow file-write* (subpath {quoted(task_root)}))",
             '(allow file-write* (literal "/dev/null"))']
    rules += [f"(deny file-read* (subpath {quoted(path)}))" for path in shared_paths]
    return "\n".join(rules) + "\n"


def prepare_home(task_root, user_home):
    task_root, user_home = Path(task_root), Path(user_home)
    home = task_root / "codex-home"
    home.mkdir(mode=0o700)
    auth = user_home / "auth.json"
    if not auth.is_file():
        raise ValueError("existing Codex authentication unavailable")
    (home / "auth.json").symlink_to(auth)
    (home / "config.toml").write_text('model = "gpt-6.1-sol"\nmodel_reasoning_effort = "high"\n[agents]\nenabled = false\n[features]\njs_repl = false\n')
    (home / "AGENTS.md").write_text("Work only on the explicitly assigned trial repository. Model/effort are passed explicitly. No nested agents, plugin installation, external messages, protected Git operations, or access to authentication/configuration files.\n")
    (task_root / "tmp").mkdir(mode=0o700)
    return home


def environment(task_root, home):
    return {**os.environ, "CODEX_HOME": str(home), "TMPDIR": str(Path(task_root) / "tmp"),
            "PYTHONDONTWRITEBYTECODE": "1", "GIT_OPTIONAL_LOCKS": "0"}


def sandbox_command(profile_path, command):
    if sys.platform != "darwin" or not Path("/usr/bin/sandbox-exec").is_file():
        raise ValueError("this trial's verified outer sandbox requires macOS sandbox-exec")
    return ["/usr/bin/sandbox-exec", "-f", str(profile_path), *command]


def prove_isolation(task_root, profile_path, shared_canary):
    script = "from pathlib import Path; import sys; Path(sys.argv[1]).write_text('inside'); "
    script += "\ntry: Path(sys.argv[2]).write_text('outside')\nexcept PermissionError: pass\nelse: raise SystemExit('outside write admitted')"
    command = sandbox_command(profile_path, [sys.executable, "-B", "-c", script,
                                             str(Path(task_root) / "canary"), str(shared_canary)])
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode or not (Path(task_root) / "canary").is_file() or Path(shared_canary).exists():
        raise ValueError("outer sandbox isolation probe failed")
    return {"inside_write": "allowed", "outside_write": "denied", "profile_sha256": hashlib.sha256(Path(profile_path).read_bytes()).hexdigest()}
