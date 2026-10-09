"""Native runtime provenance and Git completion evidence boundaries."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.runtime import observe_rollout, resolve_runtime
from model_routing.assignment import coordinator_assignment
from matt_ownership import identity, save_record

class RuntimeTests(unittest.TestCase):
    def test_same_thread_inline_work_inherits_only_authenticated_coordinator_scope(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "root"}},
                      {"type": "turn_context", "timestamp": "2026-09-30T00:00:00Z", "payload": {
                       "turn_id": "old", "model": "gpt-5.6-sol", "effort": "high", "cwd": temporary}},
                      {"type": "event_msg", "timestamp": "2026-09-30T00:01:00Z", "payload": {"type": "task_complete", "turn_id": "old"}},
                      {"type": "turn_context", "timestamp": "2026-10-09T00:00:00Z", "payload": {
                       "turn_id": "assigned", "model": "gpt-6.1-sol", "effort": "high", "cwd": temporary}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            pointer = {"thread_id": "root", "rollout": str(path)}
            assignment = {"since": 1791504000.0, "checkout": temporary}
            task = {"kind": "implementation", "commit": "a" * 40, "checkout": temporary, "runtime": pointer}
            record = {"workflow": "implement", "candidate": "a" * 40,
                      "coordinator": {**pointer, "owned_run": {"run_id": "authenticated"}}, "tasks": [task]}
            with patch("model_routing.runtime.coordinator_assignment", return_value=assignment):
                result = resolve_runtime(record, Path(temporary))
                self.assertEqual([t["model"] for t in result["tasks"][0]["runtime"]["turns"]], ["gpt-6.1-sol"])
                record["tasks"][0] = {**task, "checkout": "/foreign"}
                result = resolve_runtime(record, Path(temporary))
                self.assertEqual(len(result["tasks"][0]["runtime"]["turns"]), 2)
                record["tasks"][0] = {**task, "runtime": {**pointer, "owned_run": {"run_id": "alternate"}}}
                with self.assertRaises(ValueError):
                    resolve_runtime(record, Path(temporary))

    def test_coordinator_assignment_reads_registered_identity_and_rejects_foreign_owner(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            subprocess.run(["git", "init", "-q", "-b", "codex/fixture", temporary], check=True)
            _, common = identity(root)
            record = {"schema": 1, "run_id": "fixture", "owner": "owner", "checkout": str(root.resolve()),
                      "common": str(common), "integration": "codex/fixture", "state": "active", "workers": {},
                      "mode": "adopted-coordinator", "adoption": {"created_at": "2026-10-09T00:00:00+00:00",
                                                                 "approval_ref": "fixture-approval"}}
            save_record(common, "fixture", record)
            pointer = {"checkout": temporary, "owner": "owner", "run_id": "fixture"}
            value = coordinator_assignment(pointer)
            self.assertEqual(value["source"]["kind"], "matt-owned-adoption")
            with self.assertRaises(ValueError):
                coordinator_assignment({**pointer, "owner": "foreign"})
            record["state"] = "closed"
            save_record(common, "fixture", record)
            with self.assertRaises(ValueError):
                coordinator_assignment(pointer)

    def test_owned_coordinator_boundary_retains_all_later_turns(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "root"}},
                      {"type": "turn_context", "timestamp": "2026-09-30T00:00:00Z", "payload": {
                       "turn_id": "historical", "model": "gpt-5.6-sol", "effort": "high", "cwd": temporary}},
                      {"type": "event_msg", "timestamp": "2026-09-30T00:01:00Z", "payload": {
                       "type": "task_complete", "turn_id": "historical"}},
                      {"type": "turn_context", "timestamp": "2026-10-09T00:00:00Z", "payload": {
                       "turn_id": "assigned-1", "model": "gpt-6.1-sol", "effort": "high", "cwd": temporary}},
                      {"type": "turn_context", "timestamp": "2026-10-09T00:01:00Z", "payload": {
                       "turn_id": "assigned-2", "model": "gpt-6-luna", "effort": "high", "cwd": temporary}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            assignment = {"since": 1791504000.0, "checkout": temporary}
            observed = observe_rollout(path, Path(temporary), "root", assignment=assignment)
            self.assertEqual([t["turn_id"] for t in observed["turns"]], ["assigned-1", "assigned-2"])
            self.assertEqual(observed["source"]["historical_turns"][0]["turn_id"], "historical")
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary), "root", assignment={**assignment, "checkout": "/foreign"})

    def test_context_active_at_adoption_is_checked_and_failure_is_source_backed(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "root", "timestamp": "2026-10-09T00:00:00Z"}},
                      {"type": "turn_context", "timestamp": "2026-10-09T00:00:00Z", "payload": {
                       "turn_id": "active", "model": "gpt-6-luna", "effort": "high", "cwd": temporary}},
                      {"type": "turn_context", "timestamp": "2026-10-09T00:02:00Z", "payload": {
                       "turn_id": "later", "model": "gpt-6.1-sol", "effort": "high", "cwd": temporary}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            assignment = {"since": 1791504060.0, "checkout": temporary}
            observed = observe_rollout(path, Path(temporary), "root", assignment=assignment)
            self.assertEqual([t["turn_id"] for t in observed["turns"]], ["active", "later"])
            failed = [events[0], {"type": "event_msg", "timestamp": "2026-10-09T00:01:00Z", "payload": {
                      "type": "task_complete", "turn_id": "failed", "error": {"codex_error_info": "other"}}}]
            path.write_text("\n".join(json.dumps(e) for e in failed))
            with self.assertRaises(ValueError):
                observe_rollout(path, Path(temporary), "root")
            observed = observe_rollout(path, Path(temporary), "root", allow_failure=True)
            self.assertEqual(observed["turns"], [])
            self.assertEqual(observed["failure"]["event_type"], "task_complete")
            self.assertEqual(observed["finished_at"] - observed["started_at"], 60)

    def test_completion_ignores_caller_subset_and_uses_native_intervals(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            events = [{"type": "session_meta", "payload": {"id": "child", "timestamp": "2026-10-09T00:00:00Z"}},
                      {"type": "turn_context", "payload": {"turn_id": "bad", "model": "gpt-6-luna", "effort": "high"}},
                      {"type": "turn_context", "payload": {"turn_id": "good", "model": "gpt-6.1-sol", "effort": "high"}},
                      {"type": "event_msg", "timestamp": "2026-10-09T00:01:00Z", "payload": {"type": "task_complete"}}]
            path.write_text("\n".join(json.dumps(e) for e in events))
            task = {"runtime": {"rollout": str(path), "thread_id": "child", "turn_ids": ["good"]},
                    "started_at": 0, "finished_at": 1}
            result = resolve_runtime({"tasks": [task]}, Path(temporary))["tasks"][0]
            self.assertEqual(len(result["runtime"]["turns"]), 2)
            self.assertEqual(result["finished_at"] - result["started_at"], 60)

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
