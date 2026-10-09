"""Read configuration observations from native Codex rollout metadata."""

import hashlib
import json
from pathlib import Path


def find_rollout(home, thread_id):
    matches = list((Path(home) / "sessions").rglob(f"*{thread_id}.jsonl"))
    if len(matches) != 1:
        raise ValueError("missing or ambiguous runtime rollout")
    return matches[0]


def child_threads(parent):
    children = []
    for line in Path(parent).read_text().splitlines():
        event = json.loads(line)
        if event.get("type") != "response_item":
            continue
        item = event["payload"]
        if item.get("type") == "function_call" and "spawn_agent" in item.get("name", ""):
            children.append({"call_id": item["call_id"], "request": json.loads(item["arguments"])})
        if item.get("type") == "function_call_output":
            for child in children:
                if child["call_id"] != item.get("call_id"):
                    continue
                output = item.get("output", "")
                try:
                    child["result"] = json.loads(output) if isinstance(output, str) else output
                except ValueError:
                    child["result"] = {"unparsed": True}
    return children


def own_history(events, thread_id):
    if not events or events[0].get("type") != "session_meta":
        raise ValueError("missing native session header")
    meta = events[0]["payload"]
    if meta.get("id") != thread_id:
        raise ValueError("runtime thread identity mismatch")
    boundary = meta.get("subagent_history_start_ordinal")
    if boundary is None:
        if any(e.get("type") == "session_meta" for e in events[1:]):
            raise ValueError("conflicting native session identity")
        return meta, events[1:], []
    source = meta.get("source")
    spawn = source.get("subagent", {}).get("thread_spawn", {}) if isinstance(source, dict) else {}
    if type(boundary) is not int or not 2 <= boundary < len(events) or not spawn.get("parent_thread_id"):
        raise ValueError("invalid native subagent history boundary")
    inherited = [e["payload"].get("id") for e in events[1:boundary] if e.get("type") == "session_meta"]
    if not inherited or inherited[0] != spawn["parent_thread_id"] or thread_id in inherited:
        raise ValueError("conflicting inherited session provenance")
    own = events[boundary:]
    if any(e.get("type") == "session_meta" for e in own):
        raise ValueError("session identity beyond native fork boundary")
    return meta, own, inherited


def observe_rollout(path, runtime_root, thread_id, turn_ids=None):
    path = Path(path).resolve(strict=True)
    root = Path(runtime_root).resolve(strict=True)
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("runtime source outside configured session directory")
    data = path.read_bytes()
    events = [json.loads(line) for line in data.splitlines() if line.strip()]
    meta, own, inherited = own_history(events, thread_id)
    turns = [e["payload"] for e in own if e.get("type") == "turn_context"]
    selected = [t for t in turns if turn_ids is None or t.get("turn_id") in turn_ids]
    if not selected or (turn_ids is not None and set(turn_ids) != {t.get("turn_id") for t in selected}):
        raise ValueError("missing requested runtime turns")
    source = meta.get("source")
    spawn = source.get("subagent", {}).get("thread_spawn", {}) if isinstance(source, dict) else {}
    return {"thread_id": thread_id, "agent_role": meta.get("agent_role"),
            "agent_path": meta.get("agent_path"), "parent_thread_id": spawn.get("parent_thread_id"),
            "turns": [{k: t.get(k) for k in ("turn_id", "model", "effort", "cwd")} for t in selected],
            "source": {"kind": "codex-rollout", "path": str(path),
                       "sha256": hashlib.sha256(data).hexdigest(),
                       "history_start_ordinal": meta.get("subagent_history_start_ordinal"),
                       "inherited_session_ids": inherited,
                       "meaning": "resolved configuration, not execution/billing telemetry"}}


def find_child_rollout(home, parent_id, agent_path, started_at):
    matches = []
    for path in (Path(home) / "sessions").rglob("*.jsonl"):
        if path.stat().st_mtime < started_at:
            continue
        with path.open() as stream:
            event = json.loads(stream.readline())
        if event.get("type") != "session_meta":
            continue
        meta = event["payload"]
        source = meta.get("source")
        spawn = source.get("subagent", {}).get("thread_spawn", {}) if isinstance(source, dict) else {}
        if spawn.get("parent_thread_id") == parent_id and meta.get("agent_path") == agent_path:
            matches.append((path, meta["id"]))
    if len(matches) != 1:
        raise ValueError("missing or ambiguous native child identity")
    return matches[0]


def resolve_runtime(record, runtime_root):
    def resolve(task):
        pointer = task.get("runtime")
        if not pointer or not pointer.get("rollout"):
            return {**task, "runtime": None}
        observed = observe_rollout(pointer["rollout"], runtime_root,
                                   pointer["thread_id"], pointer.get("turn_ids"))
        return {**task, "runtime": observed}

    coordinator = resolve({"runtime": record.get("coordinator")})["runtime"]
    return {**record, "coordinator": coordinator,
            "tasks": [resolve(task) for task in record.get("tasks", [])]}
