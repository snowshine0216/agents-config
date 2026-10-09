import importlib.util
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import tarfile
import unittest


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "verify-legacy-restore.py"
spec = importlib.util.spec_from_file_location("verify_legacy_restore", SCRIPT)
restore = importlib.util.module_from_spec(spec)
spec.loader.exec_module(restore)


def file_entry(root, relative, content):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    path.chmod(0o644)
    return {"path": relative, "type": "file", "mode": 0o644,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}


def create_archive(root):
    archive = root / "archive"
    snapshot = archive / "pre-sync"
    original = root / "original"
    source_root = "/Users/archive-owner/.agents"
    recorded_archive = "/offline-original/migration"
    packages = []
    original_entries = []
    for index in range(31):
        name = f"legacy-{index:02d}"
        content = f"---\nname: {name}\n---\nLegacy fixture.\n"
        files = [file_entry(archive / "legacy" / "skills" / name, "SKILL.md", content)]
        original_entries.append(file_entry(original, f"skills/{name}/SKILL.md", content))
        packages.append({"name": name, "files": files,
                         "source": f"{source_root}/skills/{name}",
                         "archive": f"{recorded_archive}/legacy/skills/{name}"})
    templates = [file_entry(archive / "legacy" / "templates", f"template-{i}.md", "Template.\n")
                 for i in range(3)]
    legacy = {"sourceCheckout": source_root, "packages": packages,
              "templateFiles": templates, "templatesArchive": f"{recorded_archive}/legacy/templates",
              "runtimeManifest": f"{recorded_archive}/runtime-before/manifest.json"}
    (archive / "legacy" / "manifest.json").write_text(json.dumps(legacy))
    runtime = []
    for index, name in enumerate(("00-config.toml", "01-AGENTS.md", "02-config.json", "03-AGENTS.md",
                                 "04-CLAUDE.md", "05-PLAYBOOK.md", "06-settings.json", "07-policy.md")):
        entry = file_entry(archive / "runtime-before", name,
                           f"[fixture]({source_root}/skills/legacy-00/SKILL.md)\n")
        runtime.append({"backup": name, "path": f"/Users/archive-owner/runtime/{index}",
                        "mode": entry["mode"], "sha256": entry["sha256"]})
    (archive / "runtime-before" / "manifest.json").write_text(json.dumps(runtime))
    snapshot.mkdir()
    with tarfile.open(snapshot / "files.tar.gz", "w:gz") as stream:
        for entry in original_entries:
            stream.add(original / entry["path"], arcname=entry["path"])
    head, origin = "a" * 40, "b" * 40
    metadata = {"refs.txt": f"{head} refs/heads/fixture\n{origin} refs/remotes/origin/main\n",
                "worktrees.txt": f"worktree {source_root}\nHEAD {head}\nbranch refs/heads/fixture\n",
                "status.txt": "", "tracked.patch": ""}
    metadata_hashes = {name: file_entry(snapshot, name, content)["sha256"]
                       for name, content in metadata.items()}
    manifest = {"schema": 1, "root": source_root, "head": head, "cachedOriginMain": origin,
                "entries": original_entries, "metadataSha256": metadata_hashes,
                "archiveSha256": restore.sha256(snapshot / "files.tar.gz")}
    (snapshot / "manifest.json").write_text(json.dumps(manifest))
    return archive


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

    def test_complete_relocated_archive_restores_historical_contract(self):
        receipt = restore.verify(create_archive(self.root))
        self.assertEqual(receipt["status"], "verified")
        self.assertEqual(receipt["legacy"]["packageCount"], 31)
        self.assertEqual(receipt["legacy"]["templateCount"], 3)
        self.assertEqual(receipt["runtime"]["fileCount"], 8)
        self.assertEqual(receipt["temporaryCleanup"], "verified")
        self.assertEqual(receipt["references"]["runtimeSteeringPointers"]["count"], 1)
        self.assertEqual(receipt["knownHistoricalHealth"], {"passed": 115, "failed": 5})

    def test_rejects_source_checkout_different_from_snapshot_namespace(self):
        archive = create_archive(self.root)
        path = archive / "legacy" / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["sourceCheckout"] = "/Users/foreign/.agents"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(restore.RestoreError, "source namespace mismatch"):
            restore.verify(archive)

    def test_rejects_package_outside_recorded_archive_namespace(self):
        archive = create_archive(self.root)
        path = archive / "legacy" / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["packages"][0]["archive"] = "/outside/legacy/skills/legacy-00"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(restore.RestoreError, "package namespace mismatch"):
            restore.verify(archive)

    def test_rejects_runtime_outside_recorded_archive_namespace(self):
        archive = create_archive(self.root)
        path = archive / "legacy" / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["runtimeManifest"] = "/outside/runtime-before/manifest.json"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(restore.RestoreError, "runtime namespace mismatch"):
            restore.verify(archive)

    def test_historical_package_count_remains_required(self):
        archive = create_archive(self.root)
        path = archive / "legacy" / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["packages"].pop()
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(restore.RestoreError, "count or identity mismatch"):
            restore.verify(archive)

    def test_historical_runtime_count_remains_required(self):
        archive = create_archive(self.root)
        path = archive / "runtime-before" / "manifest.json"
        entries = json.loads(path.read_text())
        path.write_text(json.dumps(entries[:-1]))
        with self.assertRaisesRegex(restore.RestoreError, "runtime inventory count mismatch"):
            restore.verify(archive)

    def test_rejects_traversal_in_recorded_archive_namespace(self):
        archive = create_archive(self.root)
        path = archive / "legacy" / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["templatesArchive"] = "/offline-original/../migration/legacy/templates"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(restore.RestoreError, "unsafe manifest path"):
            restore.verify(archive)

    def test_steering_pointer_detection_uses_supplied_source_namespace(self):
        runtime = self.root / "runtime"
        runtime.mkdir()
        for owner in ("snow", "xuyin", "fixture-owner"):
            with self.subTest(owner=owner):
                source_root = f"/Users/{owner}/.agents"
                for backup in ("01-AGENTS.md", "03-AGENTS.md", "04-CLAUDE.md", "05-PLAYBOOK.md"):
                    (runtime / backup).write_text(f"See {source_root}/skills/known/SKILL.md "
                                                  "and ~/.agents/templates/missing.md")
                pointers = restore.steering_pointers(runtime, self.root / "original",
                                                     self.root / "reconciled", source_root)
                self.assertEqual(pointers["count"], 2)
                self.assertEqual(pointers["exactOriginalMissing"],
                                 ["skills/known/SKILL.md", "templates/missing.md"])

    def run_cli(self, archive):
        receipt = self.root / "failure-receipt.json"
        process = subprocess.run([sys.executable, str(SCRIPT), str(archive), "--receipt", str(receipt)],
                                 capture_output=True, text=True)
        return process, receipt

    def test_cli_restores_complete_synthetic_archive(self):
        process, receipt = self.run_cli(create_archive(self.root))
        self.assertEqual(process.returncode, 0, process.stderr)
        result = json.loads(process.stdout)
        self.assertEqual(result, json.loads(receipt.read_text()))
        self.assertEqual(result["status"], "verified")
        self.assertEqual(result["legacy"]["packageCount"], 31)
        self.assertEqual(result["temporaryCleanup"], "verified")

    def test_truncated_archive_emits_sanitized_json_failure(self):
        archive = create_archive(self.root)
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
