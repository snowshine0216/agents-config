"""Preserving installation of approved defaults and owned agent definitions."""

from datetime import datetime, timezone
import os
from pathlib import Path
import re
import shutil
import tempfile
import tomllib

from .policy import check_agents, load_policy


MANAGED = "# Managed by Matt model routing."
ROOT_DEFAULTS = {"model": "gpt-6.1-sol", "model_reasoning_effort": "high",
                 "plan_mode_reasoning_effort": "high", "review_model": "gpt-6.1-sol"}
AGENT_DEFAULTS = {"max_concurrent_threads_per_session": 3,
                  "default_subagent_model": "gpt-6.1-sol",
                  "default_subagent_reasoning_effort": "high"}
BEGIN = "<!-- matt-model-routing:start -->"
END = "<!-- matt-model-routing:end -->"


def merge_instructions(text, pointer):
    block = f"{BEGIN}\n{pointer.strip()}\n{END}"
    if BEGIN in text or END in text:
        if text.count(BEGIN) != 1 or text.count(END) != 1 or text.index(BEGIN) >= text.index(END):
            raise ValueError("ambiguous model-routing instruction ownership")
        start, end = text.index(BEGIN), text.index(END) + len(END)
        return text[:start] + block + text[end:]
    return text.rstrip() + "\n\n" + block + "\n"


def set_values(lines, values):
    result = list(lines)
    for key, value in values.items():
        literal = f'"{value}"' if isinstance(value, str) else str(value)
        replacement = f"{key} = {literal}\n"
        matches = [i for i, line in enumerate(result) if re.match(rf"\s*{re.escape(key)}\s*=", line)]
        if matches:
            result[matches[0]] = replacement
        else:
            result.append(replacement)
    return result


def merge_defaults(text):
    before = tomllib.loads(text)
    lines = text.splitlines(keepends=True)
    if lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    sections = [i for i, line in enumerate(lines) if line.lstrip().startswith("[")]
    root_end = sections[0] if sections else len(lines)
    output = set_values(lines[:root_end], ROOT_DEFAULTS) + lines[root_end:]
    starts = [i for i, line in enumerate(output) if re.fullmatch(r"\s*\[agents\]\s*(?:#.*)?\n", line)]
    if starts:
        start = starts[0] + 1
        end = next((i for i in range(start, len(output)) if output[i].lstrip().startswith("[")), len(output))
        output = output[:start] + set_values(output[start:end], AGENT_DEFAULTS) + output[end:]
    elif "agents" in before and not isinstance(before["agents"], dict):
        raise ValueError("unsupported agents configuration")
    else:
        output += ["\n[agents]\n"] + set_values([], AGENT_DEFAULTS)
    updated = "".join(output)
    after = tomllib.loads(updated)
    expected = {**before, **ROOT_DEFAULTS, "agents": {**before.get("agents", {}), **AGENT_DEFAULTS}}
    if after != expected:
        raise ValueError("configuration transformation changed unrelated values")
    return updated


def atomic_write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".model-routing-", dir=path.parent)
    try:
        with os.fdopen(fd, "w") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def install(source, destination):
    source, destination = Path(source), Path(destination)
    policy = load_policy(source / "model-routing.json")
    issues = check_agents(policy, source / "agents")
    if issues:
        raise ValueError("; ".join(issues))
    config = destination / "config.toml"
    if config.is_symlink() or (destination / "agents").is_symlink():
        raise ValueError("installation target has ambiguous symlink ownership")
    original = config.read_text() if config.exists() else ""
    changes = {config: merge_defaults(original)}
    instructions = destination / "AGENTS.md"
    if instructions.is_symlink():
        raise ValueError("foreign global instruction symlink")
    existing = instructions.read_text() if instructions.exists() else ""
    pointer = (source / "model-routing-instructions.md").read_text()
    changes[instructions] = merge_instructions(existing, pointer)
    for name in policy["roles"]:
        target = destination / "agents" / f"{name}.toml"
        content = (source / "agents" / target.name).read_text()
        if target.is_symlink():
            raise ValueError(f"foreign agent symlink: {name}")
        if target.exists() and target.read_text() != content and not target.read_text().startswith(MANAGED):
            raise ValueError(f"foreign agent definition: {name}")
        changes[target] = content
    changed = {p: text for p, text in changes.items() if not p.exists() or p.read_text() != text}
    if not changed:
        return {"status": "unchanged", "paths": []}
    backup = destination / "model-routing-backups" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    backup.mkdir(parents=True, mode=0o700)
    for path in changed:
        if path.exists():
            relative = path.relative_to(destination)
            saved = backup / relative
            saved.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, saved)
            saved.chmod(0o600)
    written = []
    try:
        for path, text in changed.items():
            atomic_write(path, text)
            written.append(path)
    except OSError:
        for path in reversed(written):
            saved = backup / path.relative_to(destination)
            if saved.exists():
                atomic_write(path, saved.read_text())
            else:
                path.unlink()
        raise
    return {"status": "installed", "paths": [str(p) for p in changed], "backup": str(backup)}
