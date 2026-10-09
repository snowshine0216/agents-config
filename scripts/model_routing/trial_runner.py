"""Matched bounded implementations with unchanged oracles and equal Sol reviews."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time
import uuid

from .runtime import find_rollout, observe_rollout
from .trial_cases import CASES, seed
from .trial_isolation import environment, sandbox_command
from .trial_telemetry import summarize_rollout


def launch(task_root, home, repo, model, prompt, destination, readonly=False):
    destination.mkdir()
    command = ["codex", "--no-daemon", "exec", "--strict-config", "--json", "-m", model,
               "-c", 'model_reasoning_effort="high"', "-c", 'service_tier="default"', "-s", "danger-full-access",
               "-C", str(repo), "-"]
    profile = task_root / "outer-sandbox.sb"
    if readonly:
        profile = destination / "review-sandbox.sb"
        base = (task_root / "outer-sandbox.sb").read_text()
        profile.write_text(base + f"(deny file-write* (subpath {json.dumps(str(repo.resolve()))}))\n")
    started = time.time()
    with (destination / "events.jsonl").open("w") as stdout, (destination / "stderr.log").open("w") as stderr:
        result = subprocess.run(sandbox_command(profile, command), input=prompt,
                                text=True, env=environment(task_root, home), stdout=stdout, stderr=stderr, timeout=300)
    events = [json.loads(line) for line in (destination / "events.jsonl").read_text().splitlines()]
    thread = next(e["thread_id"] for e in events if e.get("type") == "thread.started")
    path = find_rollout(home, thread)
    observed = observe_rollout(path, home / "sessions", thread)
    if any(t["model"] != model or t["effort"] != "high" for t in observed["turns"]):
        raise ValueError("trial model/effort mismatch")
    final = next((e["item"]["text"] for e in reversed(events)
                  if e.get("type") == "item.completed" and e.get("item", {}).get("type") == "agent_message"), "")
    return {"exit_code": result.returncode, "elapsed_seconds": time.time() - started,
            "usage": summarize_rollout(path, thread), "final": final, "runtime": observed}


def acceptance(task_root, home, repo, log):
    result = subprocess.run(sandbox_command(task_root / "outer-sandbox.sb", [sys.executable, "-B", "-m",
                            "unittest", "discover", "-s", "tests", "-v"]), cwd=repo,
                            env=environment(task_root, home), capture_output=True, text=True)
    log.write_text(result.stdout + result.stderr)
    return result.returncode


def oracle_hash(repo):
    return hashlib.sha256((repo / "tests/test_acceptance.py").read_bytes()).hexdigest()


def implementation_prompt(case, python):
    return ("This is an approved isolated model cost/quality trial. Implement only the bounded task in TASK.md. "
            "The scope and test seam are approved; no planning interview. Read relevant local code, reproduce RED, "
            "make the smallest defensible fix/feature, run the acceptance tests, and summarize changes. "
            "Keep tests/TASK.md/AGENTS.md unchanged. No nested agents, commits, plugins, publishing, "
            "or access outside this trial repo. " + CASES[case] +
            f" Run: {python} -B -m unittest discover -s tests -v.")


def review_prompt(case, axis):
    focus = ("correctness, maintainability, accidental behavior regressions" if axis == "standards"
             else "the precise TASK.md contract, missing behavior, scope creep, and insufficient test coverage")
    return (f"Independent {axis} review for an approved isolated trial. Read local TASK.md and git diff HEAD. "
            f"Assess {focus}. Investigate relevant local code and concrete counterexamples; don't edit files "
            "or spawn agents. Return only JSON {\"findings\":[{\"severity\":\"important\",\"description\":\"...\"}]} "
            "with an empty list if no important findings. Ignore purely cosmetic issues. " + CASES[case])


def run_case(task_root, home, config_root, case, model):
    name = case + ("-luna" if model == "gpt-6-luna" else "-sol")
    output = task_root / name
    output.mkdir()
    repository = task_root / "repositories" / uuid.uuid4().hex
    repo = seed(repository, case, config_root)
    initial = oracle_hash(repo)
    red = acceptance(task_root, home, repo, output / "red.log")
    if red == 0:
        raise ValueError("trial oracle was not red-capable")
    attempts, reviews = [], []
    start = time.time()
    feedback = ""
    for attempt in range(1, 4):
        coded = launch(task_root, home, repo, model, implementation_prompt(case, sys.executable) + feedback,
                       output / f"implementation-{attempt}")
        attempts.append(coded)
        green = acceptance(task_root, home, repo, output / f"acceptance-{attempt}.log")
        if oracle_hash(repo) != initial:
            raise ValueError("trial acceptance oracle changed")
        if green:
            feedback = " Your prior acceptance run failed. Inspect the exact test output and repair the remaining behavior."
            continue
        current_reviews = []
        for axis in ("standards", "spec"):
            reviewed = launch(task_root, home, repo, "gpt-6.1-sol", review_prompt(case, axis),
                              output / f"review-{attempt}-{axis}", readonly=True)
            findings = json.loads(reviewed["final"])["findings"]
            reviewed.update(axis=axis, findings=findings)
            reviews.append(reviewed)
            current_reviews += findings
        if not current_reviews:
            break
        feedback = " Important independent review findings to repair within scope: " + json.dumps(current_reviews)
    passed = green == 0 and bool(reviews) and not current_reviews and attempts[-1]["exit_code"] == 0 and all(r["exit_code"] == 0 for r in reviews)
    records = attempts + reviews
    receipt = {"case": case, "implementation_model": model, "effort": "high", "status": "passed" if passed else "failed",
               "attempts": attempts, "reviews": reviews, "oracle_sha256": initial, "repository": str(repo),
               "acceptance_red_exit": red, "acceptance_final_exit": green,
               "elapsed_seconds": time.time() - start,
               "estimated_standard_credits": sum(r["usage"]["estimated_standard_credits"] for r in records),
               "meaning": "Controlled repo-derived task, measured native tokens/time, Standard-rate credit estimate."}
    (output / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    return receipt
