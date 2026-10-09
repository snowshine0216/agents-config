"""Read configuration observations from native Codex rollout metadata."""

import hashlib
import json
from datetime import datetime
from pathlib import Path
from .assignment import coordinator_assignment


def spawn_metadata(meta):
    source = meta.get("source")
    subagent = source.get("subagent") if isinstance(source, dict) else None
    spawn = subagent.get("thread_spawn") if isinstance(subagent, dict) else None
    return spawn if isinstance(spawn, dict) else {}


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
    spawn = spawn_metadata(meta)
    if type(boundary) is not int or not 2 <= boundary < len(events) or not spawn.get("parent_thread_id"):
        raise ValueError("invalid native subagent history boundary")
    inherited = [e["payload"].get("id") for e in events[1:boundary] if e.get("type") == "session_meta"]
    if not inherited or inherited[0] != spawn["parent_thread_id"] or thread_id in inherited:
        raise ValueError("conflicting inherited session provenance")
    own = events[boundary:]
    if any(e.get("type") == "session_meta" for e in own):
        raise ValueError("session identity beyond native fork boundary")
    return meta, own, inherited


def observe_rollout(path, runtime_root, thread_id, turn_ids=None, assignment=None, allow_failure=False):
    path = Path(path).resolve(strict=True)
    root = Path(runtime_root).resolve(strict=True)
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("runtime source outside configured session directory")
    data = path.read_bytes()
    events = [json.loads(line) for line in data.splitlines() if line.strip()]
    meta, own, inherited = own_history(events, thread_id)
    contexts = [e for e in own if e.get("type") == "turn_context"]
    historical = []
    if assignment:
        if any(not e.get("timestamp") for e in contexts):
            raise ValueError("missing native timestamps for owned coordinator boundary")
        historical = [e for e in contexts if epoch(e["timestamp"]) < assignment["since"]]
        contexts = [e for e in contexts if epoch(e["timestamp"]) >= assignment["since"]]
        if historical:
            carry = historical[-1]
            ended = any(e.get("type") == "event_msg" and e.get("payload", {}).get("type") in {"task_complete", "turn_aborted"}
                        and e.get("payload", {}).get("turn_id") == carry["payload"].get("turn_id")
                        and (epoch(carry.get("timestamp")) or 0) < (epoch(e.get("timestamp")) or 0) < assignment["since"] for e in own)
            if not ended:
                contexts = [carry, *contexts]
    turns = [e["payload"] for e in contexts]
    if assignment and any(not t.get("cwd") or not Path(t["cwd"]).resolve().is_relative_to(
            Path(assignment["checkout"]).resolve()) for t in turns):
        raise ValueError("owned coordinator boundary does not match native checkout")
    selected = [t for t in turns if turn_ids is None or t.get("turn_id") in turn_ids]
    terminals = [e for e in own if e.get("type") == "event_msg"
                 and e.get("payload", {}).get("type") in {"turn_aborted", "task_complete"}]
    last_terminal = terminals[-1] if terminals else None
    failure = last_terminal if last_terminal and (last_terminal["payload"]["type"] == "turn_aborted"
                                                  or last_terminal["payload"].get("error")) else None
    if (not selected and not (allow_failure and failure)) or (turn_ids is not None and set(turn_ids) != {t.get("turn_id") for t in selected}):
        raise ValueError("missing requested runtime turns")
    spawn = spawn_metadata(meta)
    completed = [e.get("timestamp") for e in own if e.get("type") == "event_msg"
                 and e.get("payload", {}).get("type") == "task_complete"]
    latest_context = max((epoch(e.get("timestamp")) or 0 for e in contexts), default=0)
    finished = epoch(completed[-1]) if completed else None
    if finished is None and allow_failure and failure:
        finished = epoch(failure.get("timestamp"))
    if finished is not None and finished < latest_context:
        finished = None
    return {"thread_id": thread_id, "agent_role": meta.get("agent_role"),
            "agent_path": meta.get("agent_path"), "parent_thread_id": spawn.get("parent_thread_id"),
            "started_at": epoch(meta.get("timestamp")),
            "finished_at": finished,
            "failure": {"event_type": failure["payload"]["type"], "turn_id": failure["payload"].get("turn_id"),
                        "timestamp": failure.get("timestamp")} if failure else None,
            "turns": [{k: t.get(k) for k in ("turn_id", "model", "effort", "cwd")} for t in selected],
            "source": {"kind": "codex-rollout", "path": str(path),
                       "sha256": hashlib.sha256(data).hexdigest(),
                       "history_start_ordinal": meta.get("subagent_history_start_ordinal"),
                       "inherited_session_ids": inherited,
                       "assigned_run": assignment,
                       "historical_turns": [{k: e["payload"].get(k) for k in ("turn_id", "model", "effort", "cwd")} for e in historical],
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
        spawn = spawn_metadata(meta)
        if spawn.get("parent_thread_id") == parent_id and meta.get("agent_path") == agent_path:
            matches.append((path, meta["id"]))
    if len(matches) != 1:
        raise ValueError("missing or ambiguous native child identity")
    return matches[0]


def epoch(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() if value else None


def resolve_runtime(record, runtime_root):
    coordinator_pointer = record.get("coordinator") or {}
    assignment = coordinator_assignment(coordinator_pointer["owned_run"]) if coordinator_pointer.get("owned_run") else None

    def resolve(task, coordinator=False):
        pointer = task.get("runtime")
        if not pointer or not pointer.get("rollout"):
            return {**task, "runtime": None}
        inline = (record.get("workflow") == "implement" and task.get("kind") == "implementation"
                  and task.get("commit") == record.get("candidate")
                  and pointer.get("thread_id") == coordinator_pointer.get("thread_id")
                  and pointer.get("rollout") and coordinator_pointer.get("rollout")
                  and Path(pointer["rollout"]).resolve() == Path(coordinator_pointer["rollout"]).resolve()
                  and assignment and task.get("checkout")
                  and Path(task["checkout"]).resolve() == Path(assignment["checkout"]).resolve())
        if not coordinator and pointer.get("owned_run"):
            raise ValueError("task assignment must come from the authenticated coordinator")
        failed = task.get("kind") == "implementation" and task.get("status") == "superseded"
        observed = observe_rollout(pointer["rollout"], runtime_root, pointer["thread_id"],
                                   assignment=assignment if coordinator or inline else None, allow_failure=failed)
        return {**task, "runtime": observed, "started_at": observed["started_at"],
                "finished_at": observed["finished_at"]}

    coordinator = resolve({"runtime": record.get("coordinator")}, coordinator=True)["runtime"]
    return {**record, "coordinator": coordinator,
            "tasks": [resolve(task) for task in record.get("tasks", [])]}
