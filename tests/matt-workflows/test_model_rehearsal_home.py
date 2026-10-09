"""Audit a valid synthetic runtime in an explicitly selected Codex home."""

import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
COMMAND = runpy.run_path(str(ROOT / "scripts/rehearse-model-workflow.py"))["audit_command"]


class RehearsalHomeTests(unittest.TestCase):
    def test_final_audit_uses_selected_home_instead_of_the_user_home(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            repo = directory / "repo"
            repo.mkdir()
            def git(*args):
                return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()
            git("init", "-q", "-b", "codex/fixture")
            git("config", "user.name", "Fixture"); git("config", "user.email", "fixture@example.invalid")
            (repo / "file").write_text("base")
            git("add", "file"); git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            (repo / "file").write_text("candidate")
            git("add", "file"); git("commit", "-qm", "candidate")
            candidate = git("rev-parse", "HEAD")
            home = directory / "alternate-codex"
            sessions = home / "sessions"
            sessions.mkdir(parents=True)
            pointers = {}
            for name in ("root", "standards", "spec"):
                path = sessions / f"{name}.jsonl"
                events = [{"type": "session_meta", "payload": {"id": name, "timestamp": "2026-10-09T00:00:00Z"}},
                          {"type": "turn_context", "timestamp": "2026-10-09T00:00:01Z", "payload": {
                           "turn_id": name, "model": "gpt-6.1-sol", "effort": "high", "cwd": str(repo)}},
                          {"type": "event_msg", "timestamp": "2026-10-09T00:01:00Z", "payload": {"type": "task_complete"}}]
                path.write_text("\n".join(json.dumps(e) for e in events))
                pointers[name] = {"thread_id": name, "rollout": str(path)}
            record = {"schema": 1, "run_id": "fixture", "workflow": "implement", "candidate": candidate,
                      "review_base": base, "tested_revision": candidate, "coordinator": pointers["root"],
                      "integration_checks": [{"command": "fixture acceptance", "result": "passed"}],
                      "tasks": [{"id": axis, "kind": "review", "axis": axis, "agent": "matt_reviewer",
                                 "reason": "fixture independent axis", "status": "complete", "review_result": "passed",
                                 "revision": candidate, "base_revision": base, "runtime": pointers[axis]}
                                for axis in ("standards", "spec")]}
            source = directory / "record.json";source.write_text(json.dumps(record))
            receipt = directory / "receipt.json"
            result = subprocess.run(COMMAND(home, source, repo, receipt), text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
            self.assertEqual(json.loads(receipt.read_text())["status"], "verified")


if __name__ == "__main__":
    unittest.main()
