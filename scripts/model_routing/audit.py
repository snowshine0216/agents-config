"""Pure completion checks; callers obtain observations from runtime sources."""

import re
import math


SHA = re.compile(r"[0-9a-f]{40}(?:[0-9a-f]{24})?\Z")


def runtime_issues(label, observed, models, efforts, checkout=None):
    if not observed or not observed.get("turns") or not observed.get("thread_id"):
        return [f"{label}: UNVERIFIED_RUNTIME"]
    issues = []
    for turn in observed["turns"]:
        if turn.get("model") not in models:
            issues.append(f"{label}: MODEL_MISMATCH")
        if turn.get("effort") not in efforts:
            issues.append(f"{label}: EFFORT_MISMATCH")
        if checkout and turn.get("cwd") != checkout:
            issues.append(f"{label}: CHECKOUT_MISMATCH")
    return sorted(set(issues))


def task_issues(policy, task, record):
    candidate = record.get("candidate")
    label = task.get("id", "unnamed")
    role = policy["roles"].get(task.get("agent"))
    if not role or task.get("kind") not in role["kinds"]:
        return [f"{label}: INVALID_ROLE"]
    superseded = task.get("kind") == "implementation" and task.get("status") == "superseded"
    observed = task.get("runtime") or {}
    proven_nonexecuted_failure = superseded and observed.get("failure") and not observed.get("turns")
    issues = [] if proven_nonexecuted_failure else runtime_issues(label, task.get("runtime"), {role["model"]},
                            {role["model_reasoning_effort"]}, task.get("checkout"))
    if task.get("status") == "complete" and observed.get("failure"):
        issues.append(f"{label}: FAILED_RUNTIME_TASK")
    actual_role = (task.get("runtime") or {}).get("agent_role")
    if actual_role and actual_role != task.get("agent"):
        issues.append(f"{label}: ROLE_MISMATCH")
    if not task.get("reason"):
        issues.append(f"{label}: MISSING_REASON")
    if task.get("status") != "complete" and not superseded:
        issues.append(f"{label}: INCOMPLETE_TASK")
    if task["kind"] == "review" and task.get("revision") != candidate:
        issues.append(f"{label}: STALE_REVIEW")
    if task["kind"] == "review" and task.get("review_result") != "passed":
        issues.append(f"{label}: UNRESOLVED_REVIEW")
    if task["kind"] == "review" and task.get("base_revision") != record.get("review_base"):
        issues.append(f"{label}: REVIEW_BASE_MISMATCH")
    if task["kind"] == "integration" and (not task.get("checkout") or task.get("checkout") != record.get("integration_checkout")):
        issues.append(f"{label}: MISSING_INTEGRATION_CHECKOUT")
    if task["kind"] == "implementation":
        if not task.get("checkout") or (not superseded and not SHA.fullmatch(task.get("commit", ""))):
            issues.append(f"{label}: MISSING_CHECKOUT_OR_COMMIT")
        if not superseded and (not task.get("acceptance_evidence") or not passed_checks(task.get("checks"))):
            issues.append(f"{label}: MISSING_ACCEPTANCE_EVIDENCE")
        if superseded and not task.get("failure_evidence"):
            issues.append(f"{label}: MISSING_FAILURE_EVIDENCE")
    if task.get("base_revision") is not None and not SHA.fullmatch(task["base_revision"]):
        issues.append(f"{label}: INVALID_BASE_REVISION")
    return issues


def passed_checks(checks):
    return bool(checks) and all(c.get("command") and c.get("result") == "passed" for c in checks)


def concurrency_issues(tasks, policy):
    intervals = []
    for task in tasks:
        start, end = task.get("started_at"), task.get("finished_at")
        if start is None or end is None:
            return ["MISSING_TASK_INTERVAL"]
        if (not isinstance(start, (int, float)) or not isinstance(end, (int, float))
                or not math.isfinite(start) or not math.isfinite(end) or end <= start):
            return ["INVALID_TASK_INTERVAL"]
        intervals.extend([(start, 1, task["kind"]), (end, -1, task["kind"])])
    active = workers = mergers = 0
    for _, delta, kind in sorted(intervals):
        active += delta
        workers += delta if kind == "implementation" else 0
        mergers += delta if kind == "integration" else 0
        if mergers > 1:
            return ["CONCURRENT_INTEGRATION"]
        if active > policy["max_children"] or workers > policy["max_workers"]:
            return ["CONCURRENCY_EXCEEDED"]
    return []


def audit_run(policy, record):
    workflow = record.get("workflow")
    if record.get("schema") != 1 or workflow not in policy["required_reviews"] or not record.get("run_id"):
        return ["INVALID_RUN"]
    candidate = record.get("candidate", "")
    issues = [] if SHA.fullmatch(candidate) else ["INVALID_CANDIDATE"]
    if not SHA.fullmatch(record.get("review_base", "")) or record.get("review_base") == candidate:
        issues.append("MISSING_FIXED_REVIEW_BASE")
    models = {"gpt-6.1-sol", "gpt-6-luna"} if workflow == "implement" else {"gpt-6.1-sol"}
    issues += runtime_issues("coordinator", record.get("coordinator"), models, {"medium", "high", "xhigh"})
    if record.get("tested_revision") != candidate or not passed_checks(record.get("integration_checks")):
        issues.append("STALE_INTEGRATION_CHECKS")
    tasks = record.get("tasks", [])
    ids = [task.get("id") for task in tasks]
    if not all(ids) or len(set(ids)) != len(ids):
        issues.append("DUPLICATE_OR_MISSING_TASK_ID")
    reviews = [t for t in tasks if t.get("kind") == "review" and t.get("status") == "complete"]
    for axis in policy["required_reviews"][workflow]:
        if not any(t.get("axis") == axis for t in reviews):
            issues.append(f"MISSING_REVIEW: {axis}")
    threads = [t["runtime"]["thread_id"] for t in reviews if t.get("runtime")]
    authors = {(t.get("runtime") or {}).get("thread_id") for t in tasks if t.get("kind") != "review"}
    authors.add((record.get("coordinator") or {}).get("thread_id"))
    if len(set(threads)) != len(threads) or set(threads) & authors:
        issues.append("REVIEW_THREADS_NOT_INDEPENDENT")
    for task in tasks:
        issues += task_issues(policy, task, record)
    if workflow == "implement-spec":
        expected = record.get("expected_tickets")
        if not isinstance(expected, list) or not expected or len(set(expected)) != len(expected):
            issues.append("MISSING_EXPECTED_TICKETS")
        else:
            completed = {t.get("ticket_id") for t in tasks if t.get("kind") == "implementation" and t.get("status") == "complete"}
            for ticket in expected:
                if ticket not in completed:
                    issues.append(f"MISSING_TICKET: {ticket}")
    root_id = (record.get("coordinator") or {}).get("thread_id")
    children = [t for t in tasks if not (workflow == "implement" and t.get("kind") == "implementation"
                and (t.get("runtime") or {}).get("thread_id") == root_id and t.get("commit") == candidate)]
    return issues + concurrency_issues(children, policy)
