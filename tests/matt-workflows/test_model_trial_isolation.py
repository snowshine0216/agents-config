"""The isolated trial detects added source files and OS-denied shared writes."""

from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.trial_isolation import profile, prove_isolation, source_fingerprint


class TrialIsolationTests(unittest.TestCase):
    def test_directory_addition_changes_source_fingerprint(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary).resolve()
            (root / "source").write_text("same")
            before = source_fingerprint([root])
            (root / "new-source").write_text("added")
            after = source_fingerprint([Path(p) for p in before["roots"]])
            self.assertNotEqual(before["sha256"], after["sha256"])
            self.assertEqual(before["files"][str(root / "source")], after["files"][str(root / "source")])

    @unittest.skipUnless(sys.platform == "darwin", "verified macOS isolation only")
    def test_actual_outer_sandbox_allows_owned_write_and_denies_outside_write(self):
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            owned = base / "owned";owned.mkdir()
            rules = owned / "sandbox.sb";rules.write_text(profile(owned, []))
            proof = prove_isolation(owned, rules, base / "outside")
            self.assertEqual(proof["outside_write"], "denied")
            self.assertFalse((base / "outside").exists())


if __name__ == "__main__":
    unittest.main()
