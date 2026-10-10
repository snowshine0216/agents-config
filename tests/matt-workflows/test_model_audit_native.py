"""Source-backed native failures and author identities reach the audit CLI."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import matt_model_routing as cli
from matt_ownership import identity, save_record
from test_model_routing import run_record


def native_audit(failed_review=False, self_review=False, resumed_inline=False, inline_error=False,
                 active_child=None, late_success=None):
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        repo = root / "repo"
        repo.mkdir()
        home = root / "codex-home"
        sessions = home / "sessions"
        sessions.mkdir(parents=True)

        def git(*args):
            return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()

        git("init", "-q", "-b", "codex/fixture")
        git("config", "user.name", "Fixture")
        git("config", "user.email", "fixture@example.invalid")
        (repo / "file").write_text("before\n")
        git("add", "file")
        git("commit", "-qm", "base")
        base = git("rev-parse", "HEAD")
        (repo / "file").write_text("after\n")
        git("add", "file")
        git("commit", "-qm", "candidate")
        candidate = git("rev-parse", "HEAD")

        def rollout(thread, failure=False, resumed=False):
            path = sessions / (thread + ".jsonl")
            events = [
                {"type": "session_meta", "payload": {"id": thread, "timestamp": "2026-10-10T00:00:00Z"}},
                {"type": "turn_context", "timestamp": "2026-10-10T00:00:01Z", "payload": {
                    "turn_id": "t", "model": "gpt-6.1-sol", "effort": "high", "cwd": str(repo)}},
                {"type": "event_msg", "timestamp": "2026-10-10T00:00:10Z", "payload": {
                    "type": "task_complete", "turn_id": "t", **({"error": {"codex_error_info": "other"}} if failure else {})}},
            ]
            if resumed:
                events[-1]["payload"]["error"] = {"codex_error_info": "other"}
                events.append({"type": "turn_context", "timestamp": "2026-10-10T00:00:20Z", "payload": {
                    "turn_id": "resumed", "model": "gpt-6.1-sol", "effort": "high", "cwd": str(repo)}})
                if inline_error:
                    events.append({"type": "event_msg", "timestamp": "2026-10-10T00:00:30Z", "payload": {
                        "type": "task_complete", "turn_id": "resumed", "error": {"codex_error_info": "other"}}})
                if late_success:
                    events.append({"type": "event_msg", "timestamp": "2026-10-10T00:00:40Z", "payload": {
                        "type": "task_complete", "turn_id": late_success}})
            path.write_text("\n".join(json.dumps(event) for event in events))
            return {"thread_id": thread, "rollout": str(path)}

        workflow = "implement" if resumed_inline else "implement-spec" if self_review or active_child == "worker" else "ship"
        record = run_record(workflow)
        record.update(candidate=candidate, review_base=base, tested_revision=candidate,
                      integration_checkout=str(repo), coordinator=rollout("coordinator", resumed=resumed_inline))
        for task in record["tasks"]:
            if task["kind"] == "review":
                task.update(revision=candidate, base_revision=base, runtime=rollout(
                    task["id"], failure=failed_review and task["id"] == "adversarial",
                    resumed=active_child == "reviewer" and task["id"] == "standards"))
            else:
                task.update(agent="matt_implementer_sol", commit=candidate, checkout=str(repo),
                            runtime=rollout("worker", resumed=active_child == "worker"))
        if self_review:
            record["tasks"][0]["runtime"] = record["tasks"][-1]["runtime"]
        if resumed_inline:
            _, common = identity(repo)
            ownership = {"schema": 1, "run_id": "resume-fixture", "owner": "owner", "checkout": str(repo.resolve()),
                "common": str(common), "integration": "codex/fixture", "state": "active", "workers": {},
                "mode": "adopted-coordinator", "adoption": {"created_at": "2026-10-10T00:00:00+00:00",
                                                             "approval_ref": "fixture-approval"}}
            save_record(common, "resume-fixture", ownership)
            pointer = record["coordinator"]
            record["coordinator"] = {**pointer, "owned_run": {
                "checkout": str(repo), "owner": "owner", "run_id": "resume-fixture"}}
            record["tasks"].append({"id": "inline", "kind": "implementation", "agent": "matt_implementer_sol",
                "reason": "owned inline implementation", "status": "complete", "checkout": str(repo),
                "commit": candidate, "runtime": pointer, "acceptance_evidence": ["expected output"],
                "checks": [{"command": "tests", "result": "passed"}]})
        path = root / "record.json"
        path.write_text(json.dumps(record))
        return cli.execute(SimpleNamespace(source=ROOT / "codex", codex_home=home,
            command="audit", record=path, checkout=repo, output=None))


class NativeAuditTests(unittest.TestCase):
    def test_successful_independent_native_review_verifies(self):
        self.assertEqual(native_audit()["status"], "verified")

    def test_native_error_rejects_caller_claimed_pass(self):
        result = native_audit(failed_review=True)
        self.assertEqual(result["status"], "failed")
        self.assertIn("adversarial: FAILED_RUNTIME_TASK", result["issues"])
        self.assertIsNotNone(result["observed"]["tasks"][-1]["runtime"]["failure"])

    def test_native_worker_identity_cannot_supply_independent_review(self):
        result = native_audit(self_review=True)
        self.assertEqual(result["status"], "failed")
        self.assertIn("REVIEW_THREADS_NOT_INDEPENDENT", result["issues"])


if __name__ == "__main__":
    unittest.main()
