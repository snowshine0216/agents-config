"""A genuine later turn supersedes an old failure without losing its evidence."""

import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.runtime import observe_rollout
from model_routing.audit import runtime_issues
from test_model_audit_native import native_audit


def observation(resumed=True, current_failure=False, same_turn=False, missing_timestamp=False, reordered=False,
                old_model="gpt-6.1-sol", current_type="task_complete", allow_failure=False,
                unknown_terminal=False, reused_turn=False, later_success=False, success_turn="unknown"):
    with tempfile.TemporaryDirectory() as temporary:
        old = {"type": "turn_context", "timestamp": "2026-10-10T00:00:01Z", "payload": {
            "turn_id": "old", "model": old_model, "effort": "high", "cwd": temporary}}
        failure = {"type": "event_msg", "timestamp": "2026-10-10T00:00:02Z", "payload": {
            "type": "task_complete", "turn_id": "old", "error": {"codex_error_info": "other"}}}
        new = {"type": "turn_context", "timestamp": "2026-10-10T00:00:03Z", "payload": {
            "turn_id": "old" if same_turn else "new", "model": "gpt-6.1-sol", "effort": "high", "cwd": temporary}}
        if missing_timestamp:
            failure.pop("timestamp")
        if unknown_terminal:
            failure["payload"]["turn_id"] = "unknown"
        events = [{"type": "session_meta", "payload": {"id": "root", "timestamp": "2026-10-10T00:00:00Z"}}, old, failure]
        if resumed:
            events.append(new)
        if reused_turn:
            new["payload"]["turn_id"] = "prior"
            events.insert(1, {"type": "turn_context", "timestamp": "2026-10-10T00:00:00Z", "payload": {
                "turn_id": "prior", "model": "gpt-6.1-sol", "effort": "high", "cwd": temporary}})
        if reordered:
            events[2:] = [new, failure]
        if current_failure:
            events.append({"type": "event_msg", "timestamp": "2026-10-10T00:00:04Z", "payload": {
                "type": current_type, "turn_id": "new", "error": {"codex_error_info": "other"}}})
        if later_success:
            events.append({"type": "event_msg", "timestamp": "2026-10-10T00:00:05Z", "payload": {
                "type": "task_complete", "turn_id": success_turn}})
        path = Path(temporary) / "rollout.jsonl"
        path.write_text("\n".join(json.dumps(event) for event in events))
        return observe_rollout(path, Path(temporary), "root", allow_failure=allow_failure)


class RuntimeResumptionTests(unittest.TestCase):
    def test_owned_resumed_inline_candidate_verifies_through_native_audit(self):
        result = native_audit(resumed_inline=True)
        self.assertEqual(result["status"], "verified", result["issues"])
        inline = result["observed"]["tasks"][-1]["runtime"]
        self.assertIsNone(inline["finished_at"])
        self.assertEqual(len(inline["source"]["terminal_failures"]), 1)

    def test_owned_current_inline_failure_still_rejects_completion(self):
        result = native_audit(resumed_inline=True, inline_error=True)
        self.assertEqual(result["status"], "failed")
        self.assertIn("inline: FAILED_RUNTIME_TASK", result["issues"])

    def test_active_resumed_workers_and_reviewers_still_require_native_completion(self):
        for kind in ("worker", "reviewer"):
            for success in (None, "unknown"):
                with self.subTest(kind=kind, success=success):
                    result = native_audit(active_child=kind, late_success=success)
                    self.assertEqual(result["status"], "failed")
                    self.assertIn("MISSING_TASK_INTERVAL", result["issues"])

    def test_delayed_success_cannot_hide_failed_reviewer_through_native_audit(self):
        result = native_audit(active_child="reviewer", inline_error=True, late_success="t")
        self.assertEqual(result["status"], "failed")
        self.assertIn("standards: FAILED_RUNTIME_TASK", result["issues"])

    def test_unrelated_success_without_resumption_does_not_clear_failure(self):
        observed = observation(resumed=False, later_success=True)
        self.assertEqual(observed["failure"]["turn_id"], "old")
        self.assertEqual(observed["finished_at"] - observed["started_at"], 2)

    def test_delayed_old_success_does_not_clear_current_failure_or_end_current_turn(self):
        observed = observation(current_failure=True, later_success=True, success_turn="old")
        self.assertEqual(observed["failure"]["turn_id"], "new")
        self.assertEqual(observed["finished_at"] - observed["started_at"], 4)

    def test_genuine_resumed_turn_completion_provides_its_interval(self):
        observed = observation(later_success=True, success_turn="new")
        self.assertIsNone(observed["failure"])
        self.assertEqual(observed["finished_at"] - observed["started_at"], 5)

    def test_resumption_keeps_prior_model_mismatch_visible(self):
        observed = observation(old_model="gpt-6-luna")
        self.assertIsNone(observed["failure"])
        self.assertIn("task: MODEL_MISMATCH", runtime_issues("task", observed, {"gpt-6.1-sol"}, {"high"}))

    def test_genuine_later_turn_clears_active_failure_and_retains_history(self):
        observed = observation()
        self.assertIsNone(observed["failure"])
        self.assertIsNone(observed["finished_at"])
        self.assertEqual([turn["turn_id"] for turn in observed["turns"]], ["old", "new"])
        failures = observed["source"]["terminal_failures"]
        self.assertEqual(len(failures), 1)
        self.assertEqual(failures[0]["turn_id"], "old")

    def test_current_failed_terminal_is_not_cleared(self):
        observed = observation(current_failure=True)
        self.assertEqual(observed["failure"]["turn_id"], "new")
        self.assertIsNotNone(observed["finished_at"])
        self.assertEqual(len(observed["source"]["terminal_failures"]), 2)

    def test_current_abort_for_superseded_attempt_has_its_actual_interval(self):
        observed = observation(current_failure=True, current_type="turn_aborted", allow_failure=True)
        self.assertEqual(observed["failure"]["event_type"], "turn_aborted")
        self.assertIsNotNone(observed["finished_at"])
        self.assertEqual(observed["finished_at"] - observed["started_at"], 4)

    def test_context_repetition_and_unknown_or_out_of_order_provenance_do_not_clear_failure(self):
        for options in ({"same_turn": True}, {"missing_timestamp": True}, {"reordered": True},
                        {"resumed": False}, {"unknown_terminal": True}, {"reused_turn": True}):
            with self.subTest(options=options):
                self.assertIsNotNone(observation(**options)["failure"])


if __name__ == "__main__":
    unittest.main()
