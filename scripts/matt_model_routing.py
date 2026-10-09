#!/usr/bin/env python3
"""Install, select, and audit Codex model roles (Python 3.11+)."""

import argparse
import json
from pathlib import Path
import sys
import tomllib
import subprocess

from model_routing.audit import audit_run
from model_routing.install import AGENT_DEFAULTS, ROOT_DEFAULTS, install
from model_routing.policy import check_agents, load_policy, select_agent
from model_routing.runtime import observe_rollout, resolve_runtime


ROOT = Path(__file__).resolve().parents[1]


def parser():
    result = argparse.ArgumentParser(description=__doc__)
    result.add_argument("--source", type=Path, default=ROOT / "codex")
    result.add_argument("--codex-home", type=Path, default=Path.home() / ".codex")
    commands = result.add_subparsers(dest="command", required=True)
    commands.add_parser("install")
    commands.add_parser("check")
    select = commands.add_parser("select")
    select.add_argument("kind")
    select.add_argument("--complex", action="store_true")
    select.add_argument("--failed-attempts", type=int, default=0)
    observe = commands.add_parser("observe")
    observe.add_argument("rollout", type=Path)
    observe.add_argument("--thread-id", required=True)
    observe.add_argument("--turn-id", action="append")
    audit = commands.add_parser("audit")
    audit.add_argument("record", type=Path)
    audit.add_argument("--output", type=Path)
    audit.add_argument("--checkout", type=Path, required=True)
    return result


def check(source, home, policy):
    cache = json.loads((home / "models_cache.json").read_text())
    catalog = {m["slug"]: {r["effort"] for r in m.get("supported_reasoning_levels", [])}
               for m in cache["models"]}
    issues = check_agents(policy, source / "agents", catalog)
    issues += check_agents(policy, home / "agents", catalog)
    config = tomllib.loads((home / "config.toml").read_text())
    for key, value in ROOT_DEFAULTS.items():
        if config.get(key) != value:
            issues.append(f"config: {key} mismatch")
    for key, value in AGENT_DEFAULTS.items():
        if config.get("agents", {}).get(key) != value:
            issues.append(f"config: agents.{key} mismatch")
    for name in policy["roles"]:
        if (source / "agents" / f"{name}.toml").read_bytes() != (home / "agents" / f"{name}.toml").read_bytes():
            issues.append(f"{name}: installed source drift")
    return {"status": "failed" if issues else "verified", "issues": issues,
            "catalog_fetched_at": cache.get("fetched_at"),
            "note": "catalog listing does not prove successful model execution"}


def execute(args):
    policy = load_policy(args.source / "model-routing.json")
    if args.command == "install":
        return install(args.source, args.codex_home)
    if args.command == "check":
        return check(args.source, args.codex_home, policy)
    if args.command == "select":
        agent = select_agent(policy, args.kind, complex_task=args.complex, failures=args.failed_attempts)
        return {"agent": agent, "requested": policy["roles"][agent]}
    if args.command == "observe":
        return observe_rollout(args.rollout, args.codex_home / "sessions", args.thread_id, args.turn_id)
    record = json.loads(args.record.read_text())
    resolved = resolve_runtime(record, args.codex_home / "sessions")
    issues = audit_run(policy, resolved)
    head = subprocess.check_output(["git", "-C", str(args.checkout), "rev-parse", "HEAD"], text=True).strip()
    if head != record.get("candidate"):
        issues.append("CANDIDATE_HEAD_MISMATCH")
    receipt = {"status": "failed" if issues else "verified", "issues": issues,
               "run_id": record.get("run_id"), "candidate": record.get("candidate"),
               "observed": resolved, "meaning": "local compliance check, not a security boundary"}
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(receipt, indent=2) + "\n")
    return receipt


def main():
    args = parser().parse_args()
    try:
        receipt = execute(args)
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        receipt = {"status": "failed", "issues": [str(error)]}
    print(json.dumps(receipt, sort_keys=True))
    return int(receipt.get("status") == "failed")


if __name__ == "__main__":
    sys.exit(main())
