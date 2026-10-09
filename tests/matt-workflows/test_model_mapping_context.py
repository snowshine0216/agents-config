"""Real cherry-picks tolerate context drift while preserving edited bytes."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.git_evidence import check_git_evidence


BASE = 'banner = "start"\ndef choose():\n    return 0\n# alpha\n# beta\n# omega\n'


def mapping_issues(base_text, context_transform=None, mapped_transform=None):
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)

        def git(*args):
            return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()

        def commit(text, message):
            (root / "choose.py").write_text(text)
            git("add", "choose.py")
            git("commit", "-qm", message)
            return git("rev-parse", "HEAD")

        git("init", "-q", "-b", "codex/fixture")
        git("config", "user.name", "Fixture")
        git("config", "user.email", "fixture@example.invalid")
        # Ambient inter-hunk settings must not reintroduce unchanged context.
        git("config", "diff.interHunkContext", "20")
        base = commit(base_text, "base")
        git("switch", "-qc", "codex/worker")
        worker_text = base_text.replace("return 0", "return 1")
        worker = commit(worker_text, "worker")
        git("switch", "-q", "codex/fixture")
        if context_transform:
            commit(context_transform(base_text), "independent context change")
        if mapped_transform:
            commit(mapped_transform(worker_text), "claimed mapping")
        else:
            git("cherry-pick", worker)
        candidate = git("rev-parse", "HEAD")
        record = {"candidate": candidate, "review_base": base, "tasks": [
            {"id": "T1", "kind": "implementation", "status": "complete", "commit": worker,
             "integrated_commit": candidate, "integration_reason": "fixture mapping"}]}
        return check_git_evidence(root, record)


class MappingContextTests(unittest.TestCase):
    def test_context_spacing_change_preserves_valid_cherry_pick(self):
        self.assertEqual(mapping_issues(BASE, lambda text: text.replace('banner =', 'banner  =')), [])

    def test_context_trailing_spaces_preserve_valid_cherry_pick(self):
        self.assertEqual(mapping_issues(BASE, lambda text: text.replace('# beta\n', '# beta  \n')), [])

    def test_context_final_newline_change_preserves_valid_cherry_pick(self):
        self.assertEqual(mapping_issues(BASE.rstrip('\n'), lambda text: text + '\n'), [])

    def test_edited_final_newline_difference_is_rejected(self):
        issues = mapping_issues('def choose():\n    return 0\n', mapped_transform=lambda text: text.rstrip('\n'))
        self.assertIn("T1: UNVERIFIED_INTEGRATION_MAPPING", issues)


if __name__ == "__main__":
    unittest.main()
