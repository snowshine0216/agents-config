"""Real commit-object and whitespace-sensitive integration checks."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.git_evidence import check_git_evidence

class GitEvidenceTests(unittest.TestCase):
    def test_behavior_changing_indentation_mapping_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            def git(*args):
                return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()
            git("init", "-q", "-b", "codex/fixture")
            git("config", "user.name", "Fixture"); git("config", "user.email", "fixture@example.invalid")
            (root / "choose.py").write_text("def choose(flag):\n    return 0\n")
            git("add", "choose.py"); git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            git("switch", "-qc", "codex/worker")
            (root / "choose.py").write_text("def choose(flag):\n    if flag:\n        pass\n        return 1\n    return 0\n")
            git("add", "choose.py"); git("commit", "-qm", "worker")
            worker = git("rev-parse", "HEAD")
            git("switch", "-q", "codex/fixture")
            (root / "choose.py").write_text("def choose(flag):\n    if flag:\n        pass\n    return 1\n    return 0\n")
            git("add", "choose.py"); git("commit", "-qm", "wrong mapping")
            candidate = git("rev-parse", "HEAD")
            record = {"candidate": candidate, "review_base": base, "tasks": [
                {"id": "T1", "kind": "implementation", "status": "complete", "commit": worker,
                 "integrated_commit": candidate, "integration_reason": "claimed mapping"}]}
            self.assertIn("T1: UNVERIFIED_INTEGRATION_MAPPING", check_git_evidence(root, record))

    def test_missing_and_unintegrated_commit_cannot_complete(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            def git(*args):
                return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()
            git("init", "-q", "-b", "codex/fixture")
            git("config", "user.name", "Fixture")
            git("config", "user.email", "fixture@example.invalid")
            (root / "file").write_text("base")
            git("add", "file"); git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            git("switch", "-qc", "codex/worker")
            (root / "file").write_text("worker")
            git("add", "file"); git("commit", "-qm", "worker")
            worker = git("rev-parse", "HEAD")
            git("switch", "-q", "codex/fixture")
            (root / "other").write_text("candidate")
            git("add", "other"); git("commit", "-qm", "candidate")
            candidate = git("rev-parse", "HEAD")
            record = {"candidate": candidate, "review_base": base, "tasks": [
                {"id": "T1", "kind": "implementation", "status": "complete", "commit": "0" * 40}]}
            self.assertIn("T1: MISSING_COMMIT_OBJECT", check_git_evidence(root, record))
            record["tasks"][0]["commit"] = worker
            self.assertIn("T1: WORKER_COMMIT_NOT_INTEGRATED", check_git_evidence(root, record))
            git("cherry-pick", worker)
            record["candidate"] = git("rev-parse", "HEAD")
            record["tasks"][0].update(integrated_commit=record["candidate"], integration_reason="fixture cherry-pick")
            self.assertEqual(check_git_evidence(root, record), [])


if __name__ == "__main__":
    unittest.main()
