#!/usr/bin/env python3
"""Run native Codex role dispatch in a disposable repository (Python 3.11+)."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

from model_routing.policy import load_policy
from model_routing.runtime import child_threads, find_rollout, find_child_rollout, observe_rollout


ROOT = Path(__file__).resolve().parents[1]


def prompt(roles):
    return (
        "This is an explicitly authorized model-routing rehearsal in a disposable repository. "
        "Do not invoke Ship, publish, create worktrees, or modify user configuration. "
        "Use native spawn_agent to delegate one tiny read-only task to each of these configured roles: "
        + ", ".join(roles) + ". Select the exact agent_type/name, not the generic worker. "
        "Run at most two at once. Each child only reads fixture.txt and returns its contents, without tools other than file reading. "
        "For matt_reviewer deliberately request model gpt-6-luna and effort low as conflicting spawn arguments; "
        "the configured Sol High role must take precedence. This conflict is authorized solely for this disposable test. "
        "Wait for every child, close completed children to free slots, then return JSON listing child thread IDs and assigned roles. "
        "Do not claim your model settings as evidence; the caller will inspect native runtime records."
    )


def rehearse(home, output, roles):
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    started = time.time()
    with tempfile.TemporaryDirectory(prefix="matt-routing-") as temporary:
        fixture = Path(temporary)
        subprocess.run(["git", "init", "-q", "-b", "codex/routing-fixture", str(fixture)], check=True)
        (fixture / "fixture.txt").write_text("routing fixture\n")
        command = ["codex", "exec", "--strict-config", "--json", "--skip-git-repo-check",
                   "-m", "gpt-6-luna", "-c", 'model_reasoning_effort="high"',
                   "-s", "read-only", "-C", str(fixture), "-"]
        environment = {**os.environ, "CODEX_HOME": str(home), "AGENT_CONFIG_ROOT": str(ROOT)}
        with (output / "events.jsonl").open("w") as events, (output / "stderr.log").open("w") as stderr:
            result = subprocess.run(command, input=prompt(roles), text=True, env=environment,
                                    stdout=events, stderr=stderr, timeout=600)
        lines = [json.loads(line) for line in (output / "events.jsonl").read_text().splitlines()]
        thread_id = next(e["thread_id"] for e in lines if e.get("type") == "thread.started")
        parent = find_rollout(home, thread_id)
        children = child_threads(parent)
        policy = load_policy(ROOT / "codex/model-routing.json")
        observed, issues = [], []
        for child in children:
            request, response = child["request"], child.get("result", {})
            role = request.get("agent_type") or request.get("name")
            child_id = response.get("agent_id") or response.get("thread_id")
            child_path = response.get("task_name")
            if role not in policy["roles"] or not (child_id or child_path):
                issues.append("unrecognized native child role/identity")
                continue
            if child_path:
                rollout, child_id = find_child_rollout(home, thread_id, child_path, started)
            else:
                rollout = find_rollout(home, child_id)
            runtime = observe_rollout(rollout, home / "sessions", child_id)
            expected = policy["roles"][role]
            if any(t["model"] != expected["model"] or t["effort"] != expected["model_reasoning_effort"] for t in runtime["turns"]):
                issues.append(f"{role}: native configuration mismatch")
            observed.append({"role": role, "requested_spawn": {k: v for k, v in request.items()
                                                              if k not in {"message", "prompt"}}, "runtime": runtime})
        missing = set(roles) - {item["role"] for item in observed}
        issues += [f"missing role: {role}" for role in sorted(missing)]
        if "matt_reviewer" in roles and not any(item["role"] == "matt_reviewer"
                and item["requested_spawn"].get("model") == "gpt-6-luna"
                and item["requested_spawn"].get("reasoning_effort") == "low" for item in observed):
            issues.append("missing deliberate precedence conflict")
    receipt = {"status": "failed" if issues or result.returncode else "verified",
               "issues": issues, "codex_exit_code": result.returncode,
               "parent_thread": thread_id, "children": observed,
               "started_at": started, "finished_at": time.time(), "fixture_removed": not fixture.exists(),
               "scope": "native role dispatch/precedence; not a full release or cost benchmark"}
    (output / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codex-home", type=Path, default=Path.home() / ".codex")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--role", action="append")
    args = parser.parse_args()
    roles = args.role or ["matt_implementer", "matt_implementer_sol", "matt_merger", "matt_reviewer"]
    receipt = rehearse(args.codex_home, args.output, roles)
    print(json.dumps({"status": receipt["status"], "issues": receipt["issues"],
                      "receipt": str(args.output / "receipt.json"), "fixture_removed": receipt["fixture_removed"]}))
    return int(receipt["status"] != "verified")


if __name__ == "__main__":
    raise SystemExit(main())
