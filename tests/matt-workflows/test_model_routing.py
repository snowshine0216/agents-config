"""Behavioral checks at routing, installation, and completion boundaries."""

import json
from pathlib import Path
import sys
import tempfile
import tomllib
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.policy import load_policy, select_agent
from model_routing.install import merge_defaults, install
from model_routing.audit import audit_run

ROOT = Path(__file__).resolve().parents[2]
POLICY = ROOT / "codex" / "model-routing.json"
SHA = "a" * 40
BASE = "b" * 40


def observation(model="gpt-6.1-sol", effort="high", cwd="/owned", thread="thread"):
    return {"thread_id": thread, "turns": [{"turn_id": "turn", "model": model,
             "effort": effort, "cwd": cwd}], "source": {"kind": "codex-rollout"}}


def review(axis):
    return {"id": axis, "kind": "review", "axis": axis, "agent": "matt_reviewer",
            "reason": "required independent review", "revision": SHA, "base_revision": BASE,
            "review_result": "passed",
            "runtime": observation(thread=axis), "status": "complete", "started_at": 10, "finished_at": 20}


def run_record(workflow="ship"):
    axes = ["standards", "spec", "adversarial"] if workflow == "ship" else ["standards", "spec"]
    record = {"schema": 1, "run_id": "fixture", "workflow": workflow, "candidate": SHA,
            "review_base": BASE, "integration_checkout": "/owned",
            "coordinator": observation(), "tested_revision": SHA,
            "integration_checks": [{"command": "tests", "result": "passed"}],
            "tasks": [review(axis) for axis in axes]}
    if workflow == "implement-spec":
        record["expected_tickets"] = ["T1"]
        record["tasks"].append({"id": "worker", "ticket_id": "T1", "kind": "implementation",
                               "agent": "matt_implementer", "reason": "bounded", "checkout": "/owned",
                               "commit": SHA, "runtime": observation("gpt-6-luna", thread="worker"),
                               "acceptance_evidence": ["literal expected output"],
                               "checks": [{"command": "tests", "result": "passed"}],
                               "status": "complete", "started_at": 1, "finished_at": 2})
    return record


class SelectionTests(unittest.TestCase):
    def setUp(self):
        self.policy = load_policy(POLICY)

    def test_bounded_work_and_two_attempt_escalation(self):
        self.assertEqual(select_agent(self.policy, "implementation"), "matt_implementer")
        self.assertEqual(select_agent(self.policy, "implementation", failures=1), "matt_implementer")
        self.assertEqual(select_agent(self.policy, "implementation", failures=2), "matt_implementer_sol")

    def test_decisions_and_reviews_keep_sol(self):
        self.assertEqual(select_agent(self.policy, "planning"), "matt_planner")
        self.assertEqual(select_agent(self.policy, "review"), "matt_reviewer")
        self.assertEqual(select_agent(self.policy, "review", complex_task=True), "matt_reviewer_xhigh")


class InstallationTests(unittest.TestCase):
    def test_preserves_unrelated_config_and_is_idempotent(self):
        original = 'model = "gpt-6.1-sol"\n# keep\n[features]\njs_repl = false\n[agents]\ninterrupt_message = false\n'
        updated = merge_defaults(original)
        self.assertEqual(merge_defaults(updated), updated)
        parsed = tomllib.loads(updated)
        self.assertEqual(parsed["features"], {"js_repl": False})
        self.assertFalse(parsed["agents"]["interrupt_message"])
        self.assertEqual(parsed["agents"]["default_subagent_model"], "gpt-6.1-sol")
        self.assertEqual(parsed["plan_mode_reasoning_effort"], "high")

    def test_rejects_foreign_agent_without_partial_install(self):
        with tempfile.TemporaryDirectory() as temporary:
            target = Path(temporary)
            (target / "agents").mkdir()
            (target / "agents/matt_reviewer.toml").write_text('name = "foreign"\n')
            (target / "config.toml").write_text('[features]\njs_repl = false\n')
            before = (target / "config.toml").read_bytes()
            with self.assertRaises(ValueError):
                install(ROOT / "codex", target)
            self.assertEqual((target / "config.toml").read_bytes(), before)
            self.assertFalse((target / "agents/matt_implementer.toml").exists())


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.policy = load_policy(POLICY)

    def test_complete_ship_and_implementation(self):
        for workflow in ("ship", "implement", "implement-spec"):
            self.assertEqual(audit_run(self.policy, run_record(workflow)), [])

    def test_rejects_luna_reviewer_even_if_requested_sol(self):
        record = run_record()
        record["tasks"][0]["runtime"] = observation("gpt-6-luna")
        self.assertIn("standards: MODEL_MISMATCH", audit_run(self.policy, record))

    def test_rejects_source_backed_failure_for_completed_reviewer(self):
        record = run_record()
        record["tasks"][0]["runtime"]["failure"] = {"event_type": "task_complete"}
        self.assertIn("standards: FAILED_RUNTIME_TASK", audit_run(self.policy, record))

    def test_reviewer_cannot_reuse_a_worker_or_integration_thread(self):
        for kind in ("implementation", "integration"):
            with self.subTest(kind=kind):
                record = run_record("implement-spec")
                task = record["tasks"][-1]
                if kind == "integration":
                    task = {"id": "merger", "kind": kind, "agent": "matt_merger_high",
                            "reason": "integrate", "status": "complete", "checkout": "/owned",
                            "runtime": observation(thread="merger"), "started_at": 3, "finished_at": 4}
                    record["tasks"].append(task)
                else:
                    task["agent"] = "matt_implementer_sol"
                    task["runtime"] = observation(thread="worker")
                record["tasks"][0]["runtime"] = task["runtime"]
                self.assertIn("REVIEW_THREADS_NOT_INDEPENDENT", audit_run(self.policy, record))

    def test_rejects_missing_axis_and_stale_checks(self):
        record = run_record()
        record["tasks"].pop()
        record["tested_revision"] = "b" * 40
        issues = audit_run(self.policy, record)
        self.assertIn("MISSING_REVIEW: adversarial", issues)
        self.assertIn("STALE_INTEGRATION_CHECKS", issues)

    def test_rejects_missing_runtime_and_duplicate_review_thread(self):
        record = run_record()
        record["coordinator"] = None
        record["tasks"][1]["runtime"]["thread_id"] = "standards"
        issues = audit_run(self.policy, record)
        self.assertIn("coordinator: UNVERIFIED_RUNTIME", issues)
        self.assertIn("REVIEW_THREADS_NOT_INDEPENDENT", issues)

    def test_rejects_missing_acceptance_and_foreign_checkout(self):
        record = run_record("implement-spec")
        worker = {"id": "T1", "kind": "implementation", "agent": "matt_implementer",
                  "reason": "bounded", "checkout": "/owned", "commit": SHA,
                  "runtime": observation("gpt-6-luna", cwd="/foreign"), "status": "complete"}
        record["tasks"].append(worker)
        issues = audit_run(self.policy, record)
        self.assertIn("T1: CHECKOUT_MISMATCH", issues)
        self.assertIn("T1: MISSING_ACCEPTANCE_EVIDENCE", issues)

    def test_rejects_omitted_ticket_and_excess_workers(self):
        record = run_record("implement-spec")
        record["expected_tickets"].append("T2")
        self.assertIn("MISSING_TICKET: T2", audit_run(self.policy, record))
        worker = record["tasks"][-1]
        record["tasks"] += [{**worker, "id": f"extra-{i}"} for i in range(2)]
        self.assertIn("CONCURRENCY_EXCEEDED", audit_run(self.policy, record))

    def test_direct_luna_implementation_keeps_sol_review(self):
        record = run_record("implement")
        record["coordinator"] = observation("gpt-6-luna")
        self.assertEqual(audit_run(self.policy, record), [])

    def test_inline_direct_work_is_not_counted_as_an_unfinished_child(self):
        record = run_record("implement")
        record["coordinator"] = observation("gpt-6-luna", thread="root")
        record["tasks"].append({"id": "T1", "kind": "implementation", "agent": "matt_implementer",
                               "reason": "direct inline work", "status": "complete", "checkout": "/owned",
                               "commit": SHA, "runtime": observation("gpt-6-luna", thread="root"),
                               "checks": [{"command": "tests", "result": "passed"}],
                               "acceptance_evidence": ["known expected output"], "started_at": 0, "finished_at": None})
        self.assertEqual(audit_run(self.policy, record), [])

    def test_source_proven_nonexecuted_attempt_allows_successful_fallback(self):
        record = run_record("implement-spec")
        record["tasks"].append({"id": "failed", "kind": "implementation", "agent": "matt_implementer",
                               "reason": "unavailable cheap model", "status": "superseded", "checkout": "/owned",
                               "runtime": {"thread_id": "failed", "turns": [], "failure": {"event_type": "task_complete"}},
                               "failure_evidence": ["native terminal error"], "started_at": 0, "finished_at": 1})
        self.assertEqual(audit_run(self.policy, record), [])

    def test_review_base_and_serialized_integration_are_required(self):
        record = run_record("implement-spec")
        record["tasks"][0]["base_revision"] = SHA
        self.assertIn("standards: REVIEW_BASE_MISMATCH", audit_run(self.policy, record))
        merger = {"id": "merge-1", "kind": "integration", "agent": "matt_merger",
                  "reason": "integrate", "status": "complete", "runtime": observation(effort="medium"),
                  "started_at": 3, "finished_at": 4}
        record["tasks"] += [merger, {**merger, "id": "merge-2"}]
        issues = audit_run(self.policy, record)
        self.assertIn("merge-1: MISSING_INTEGRATION_CHECKOUT", issues)
        self.assertIn("CONCURRENT_INTEGRATION", issues)

    def test_escalation_preserves_failed_attempt_without_claiming_it_complete(self):
        record = run_record("implement-spec")
        completed = record["tasks"][-1]
        attempt = {**completed, "id": "failed-attempt", "status": "superseded",
                   "commit": None, "acceptance_evidence": [], "checks": [],
                   "failure_evidence": ["two focused attempts failed"], "started_at": 0, "finished_at": 1}
        record["tasks"].append(attempt)
        self.assertEqual(audit_run(self.policy, record), [])




if __name__ == "__main__":
    unittest.main()
