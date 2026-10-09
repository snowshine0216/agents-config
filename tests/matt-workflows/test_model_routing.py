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
from model_routing.runtime import observe_rollout

ROOT = Path(__file__).resolve().parents[2]
POLICY = ROOT / "codex" / "model-routing.json"
SHA = "a" * 40


def observation(model="gpt-6.1-sol", effort="high", cwd="/owned", thread="thread"):
    return {"thread_id": thread, "turns": [{"turn_id": "turn", "model": model,
             "effort": effort, "cwd": cwd}], "source": {"kind": "codex-rollout"}}


def review(axis):
    return {"id": axis, "kind": "review", "axis": axis, "agent": "matt_reviewer",
            "reason": "required independent review", "revision": SHA,
            "review_result": "passed",
            "runtime": observation(thread=axis), "status": "complete", "started_at": 10, "finished_at": 20}


def run_record(workflow="ship"):
    axes = ["standards", "spec", "adversarial"] if workflow == "ship" else ["standards", "spec"]
    record = {"schema": 1, "run_id": "fixture", "workflow": workflow, "candidate": SHA,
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

    def test_escalation_preserves_failed_attempt_without_claiming_it_complete(self):
        record = run_record("implement-spec")
        completed = record["tasks"][-1]
        attempt = {**completed, "id": "failed-attempt", "status": "superseded",
                   "commit": None, "acceptance_evidence": [], "checks": [],
                   "failure_evidence": ["two focused attempts failed"], "started_at": 0, "finished_at": 1}
        record["tasks"].append(attempt)
        self.assertEqual(audit_run(self.policy, record), [])


class RuntimeTests(unittest.TestCase):
    def test_bounded_fork_preserves_parent_provenance_and_reads_only_child_turns(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "fork.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "child",
                       "subagent_history_start_ordinal": 3, "source": {"subagent": {"thread_spawn": {
                       "parent_thread_id": "parent", "depth": 1}}}}},
                      {"type": "session_meta", "payload": {"id": "parent"}},
                      {"type": "turn_context", "payload": {"turn_id": "inherited", "model": "gpt-6-luna", "effort": "low"}},
                      {"type": "turn_context", "payload": {"turn_id": "own", "model": "gpt-6.1-sol", "effort": "high"}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            observed = observe_rollout(path, Path(temporary), "child")
            self.assertEqual([t["turn_id"] for t in observed["turns"]], ["own"])
            self.assertEqual(observed["source"]["inherited_session_ids"], ["parent"])
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary), "child", ["inherited"])
            events[0]["payload"]["subagent_history_start_ordinal"] = 1
            path.write_text("\n".join(json.dumps(e) for e in events))
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary), "child")

    def test_reads_runtime_metadata_without_trusting_worker_report(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "actual"}},
                      {"type": "turn_context", "payload": {"turn_id": "t1", "model": "gpt-6-luna",
                       "effort": "high", "cwd": "/owned"}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            observed = observe_rollout(path, Path(temporary), "actual")
            self.assertEqual(observed["turns"][0]["model"], "gpt-6-luna")
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary), "claimed")
            (Path(temporary) / "elsewhere").mkdir()
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary) / "elsewhere", "actual")


if __name__ == "__main__":
    unittest.main()
