import importlib.util
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "verify-legacy-restore.py"
ARCHIVE = Path("/Users/snow/.agents-archive/2026-10-09-matt-single-route")
spec = importlib.util.spec_from_file_location("verify_legacy_restore", SCRIPT)
restore = importlib.util.module_from_spec(spec)
spec.loader.exec_module(restore)


class LegacyRestoreTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)

    def test_checker_uses_owned_sibling_helper(self):
        checker_path = self.root / "verify-legacy-restore.py"
        shutil.copyfile(SCRIPT, checker_path)
        (self.root / "snapshot_archive.py").write_text("CHECKOUT_MARKER = 'owned fixture'\n")
        fixture_spec = importlib.util.spec_from_file_location("owned_checker", checker_path)
        checker = importlib.util.module_from_spec(fixture_spec)
        fixture_spec.loader.exec_module(checker)
        helper = checker.load_snapshot_module()
        self.assertEqual(helper.CHECKOUT_MARKER, "owned fixture")

    def test_inventory_rejects_tampered_source(self):
        source = self.root / "source"
        source.mkdir()
        (source / "SKILL.md").write_text("changed")
        entries = [{"path": "SKILL.md", "type": "file", "sha256": "0" * 64, "mode": 0o644}]
        with self.assertRaisesRegex(restore.RestoreError, "source file mismatch"):
            restore.copy_inventory(source, self.root / "target", entries)

    def test_inventory_rejects_missing_template(self):
        entries = [{"path": "plan-template.md", "type": "file", "sha256": "0" * 64, "mode": 0o644}]
        with self.assertRaises(FileNotFoundError):
            restore.copy_inventory(self.root / "templates", self.root / "target", entries)

    def test_runtime_rejects_missing_backup(self):
        archive = self.root / "archive" / "runtime-before"
        archive.mkdir(parents=True)
        entries = [{"backup": f"{i:02d}.json", "path": f"/private/{i}.json",
                    "sha256": "0" * 64, "mode": 0o600} for i in range(8)]
        (archive / "manifest.json").write_text(json.dumps(entries))
        with self.assertRaises(FileNotFoundError):
            restore.restore_runtime(archive.parent, self.root / "restored")

    def test_inventory_rejects_escaping_symlink(self):
        source = self.root / "source"
        source.mkdir()
        (source / "escape").symlink_to("../../outside")
        entries = [{"path": "escape", "type": "symlink", "target": "../../outside", "mode": 0o777}]
        with self.assertRaisesRegex(restore.RestoreError, "unsafe symlink target"):
            restore.copy_inventory(source, self.root / "target", entries)

    def test_reference_definition_reports_missing_local_target(self):
        (self.root / "SKILL.md").write_text("[details]: ./missing.md\n")
        result = restore.local_links(self.root)
        self.assertEqual(result["missing"], ["SKILL.md -> ./missing.md"])

    def run_cli(self, archive):
        receipt = self.root / "failure-receipt.json"
        process = subprocess.run([sys.executable, str(SCRIPT), str(archive), "--receipt", str(receipt)],
                                 capture_output=True, text=True)
        return process, receipt

    def test_truncated_archive_emits_sanitized_json_failure(self):
        archive = self.root / "archive"
        shutil.copytree(ARCHIVE / "pre-sync", archive / "pre-sync")
        (archive / "legacy").mkdir()
        shutil.copyfile(ARCHIVE / "legacy" / "manifest.json", archive / "legacy" / "manifest.json")
        tar_path = archive / "pre-sync" / "files.tar.gz"
        original_bytes = tar_path.read_bytes()
        tar_path.write_bytes(original_bytes[:len(original_bytes) // 2])
        manifest_path = archive / "pre-sync" / "manifest.json"
        manifest = json.loads(manifest_path.read_text())
        manifest["archiveSha256"] = hashlib.sha256(tar_path.read_bytes()).hexdigest()
        manifest_path.write_text(json.dumps(manifest))
        process, receipt = self.run_cli(archive)
        self.assertNotEqual(process.returncode, 0)
        self.assertTrue(receipt.exists())
        self.assertEqual(json.loads(process.stdout), json.loads(receipt.read_text()))
        self.assertEqual(json.loads(process.stdout)["issue"], "ARCHIVE_DECODE_FAILED")
        self.assertNotIn("Traceback", process.stderr)

    def test_secret_marked_missing_path_is_not_emitted(self):
        marker = "SECRET_MARKER_" + "x" * 90
        archive = self.root / marker
        process, receipt = self.run_cli(archive)
        self.assertNotEqual(process.returncode, 0)
        self.assertTrue(receipt.exists())
        self.assertEqual(json.loads(process.stdout), json.loads(receipt.read_text()))
        self.assertEqual(json.loads(process.stdout)["issue"], "ARCHIVE_IO_FAILED")
        self.assertNotIn(marker, process.stdout + process.stderr + receipt.read_text())
        self.assertNotIn("Traceback", process.stderr)


if __name__ == "__main__":
    unittest.main()
