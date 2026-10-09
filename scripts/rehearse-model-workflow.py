#!/usr/bin/env python3
"""Rehearse actual Matt implementation in a disposable repository (Python 3.11+)."""

import argparse
import json
import os
import sys
from pathlib import Path
import subprocess
import tempfile
import time

from model_routing.fixtures import seed_repository, workflow_prompt
from model_routing.policy import load_policy
from model_routing.runtime import child_threads, find_rollout, find_child_rollout, observe_rollout


ROOT = Path(__file__).resolve().parents[1]


def audit_command(home, record, checkout, output):
    return [sys.executable, "-B", str(ROOT / "scripts/matt_model_routing.py"),
            "--codex-home", str(home), "audit", str(record),
            "--checkout", str(checkout), "--output", str(output)]


def run(home, output, workflow):
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    issues, children = [], []
    started = time.time()
    with tempfile.TemporaryDirectory(prefix="matt-workflow-") as temporary:
        root, tickets = seed_repository(temporary, workflow)
        model = "gpt-6.1-sol" if workflow == "implement-spec" else "gpt-6-luna"
        base = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
        command = ["codex", "exec", "--strict-config", "--json", "-m", model,
                   "-c", 'model_reasoning_effort="high"', "-s", "danger-full-access", "-C", str(root),
                   "-c", "sandbox_workspace_write.writable_roots=" + json.dumps([str(output)]), "-"]
        with (output / "events.jsonl").open("w") as events, (output / "stderr.log").open("w") as stderr:
            result = subprocess.run(command, input=workflow_prompt(root, output, workflow), text=True,
                                    stdout=events, stderr=stderr, timeout=900,
                                    env={**os.environ, "CODEX_HOME": str(home), "AGENT_CONFIG_ROOT": str(ROOT),
                                         "PYTHONDONTWRITEBYTECODE": "1"})
        events = [json.loads(line) for line in (output / "events.jsonl").read_text().splitlines()]
        parent_id = next(e["thread_id"] for e in events if e.get("type") == "thread.started")
        parent = find_rollout(home, parent_id)
        policy = load_policy(ROOT / "codex/model-routing.json")
        for child in child_threads(parent):
            request, response = child["request"], child.get("result", {})
            role = request.get("agent_type")
            if role not in policy["roles"] or not response.get("task_name"):
                issues.append("unrecognized native child role")
                continue
            path, child_id = find_child_rollout(home, parent_id, response["task_name"], started)
            observed = observe_rollout(path, home / "sessions", child_id)
            expected = policy["roles"][role]
            if any(t["model"] != expected["model"] or t["effort"] != expected["model_reasoning_effort"] for t in observed["turns"]):
                issues.append(role + ": native mismatch")
            children.append({"role": role, "runtime": observed})
        checks = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"],
                                cwd=root, text=True, capture_output=True)
        (output / "tests.log").write_text(checks.stdout + checks.stderr)
        head = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
        dirty = subprocess.check_output(["git", "-C", str(root), "status", "--porcelain"], text=True).strip()
        worktrees = subprocess.check_output(["git", "-C", str(root), "worktree", "list", "--porcelain"], text=True)
        if checks.returncode:
            issues.append("fixture acceptance tests failed")
        if head == base or dirty:
            issues.append("fixture work not fully committed")
        record = output / "record.json"
        if not record.exists():
            issues.append("missing native workflow routing record")
        else:
            audit = subprocess.run(audit_command(home, record, root, output / "audit.json"),
                                   text=True, capture_output=True)
            if audit.returncode:
                issues.append("native workflow routing audit failed")
        if sum(c["role"].startswith("matt_reviewer") for c in children) < 2:
            issues.append("missing two independent Sol reviewers")
        if workflow == "implement-spec" and sum(c["role"] == "matt_implementer" for c in children) < 2:
            issues.append("missing two Luna implementers")
        if workflow == "implement-spec" and not any(c["role"].startswith("matt_merger") for c in children):
            issues.append("missing configured Sol merger")
        if worktrees.count("worktree ") != 1:
            issues.append("leftover owned worktrees")
    receipt = {"status": "failed" if issues or result.returncode else "verified", "issues": issues,
               "workflow": workflow, "codex_exit_code": result.returncode, "test_exit_code": checks.returncode,
               "candidate": head, "expected_tickets": tickets, "parent_thread": parent_id,
               "children": children, "fixture_removed": not Path(temporary).exists(),
               "started_at": started, "finished_at": time.time(),
               "scope": "native disposable workflow; no publication or cost benchmark"}
    (output / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workflow", choices=["implement", "implement-spec"])
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--codex-home", type=Path, default=Path.home() / ".codex")
    args = parser.parse_args()
    receipt = run(args.codex_home, args.output, args.workflow)
    print(json.dumps({"status": receipt["status"], "issues": receipt["issues"],
                      "receipt": str(args.output / "receipt.json")}))
    return int(receipt["status"] != "verified")


if __name__ == "__main__":
    raise SystemExit(main())
