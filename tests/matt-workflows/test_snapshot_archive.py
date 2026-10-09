import hashlib
import io
import json
import os
import pathlib
import stat
import subprocess
import sys
import tarfile
import tempfile
import unittest


PROJECT = pathlib.Path(__file__).resolve().parents[2]
CLI = PROJECT / "scripts" / "verify-preservation-snapshot.py"


def restored_symlink_mode():
    with tempfile.TemporaryDirectory() as directory:
        link = pathlib.Path(directory) / "link"
        os.symlink("target", link)
        return stat.S_IMODE(link.lstat().st_mode)


def make_snapshot(root, members, entries, deleted=()):
    archive_path = root / "files.tar.gz"
    with archive_path.open("wb") as archive_file:
        with tarfile.open(fileobj=archive_file, mode="w:gz") as archive:
            for name, kind, payload, mode, target in members:
                member = tarfile.TarInfo(name)
                member.mode = mode
                if kind == "file":
                    member.size = len(payload)
                    archive.addfile(member, io.BytesIO(payload))
                elif kind == "symlink":
                    member.type = tarfile.SYMTYPE
                    member.linkname = target
                    archive.addfile(member)
                elif kind == "directory":
                    member.type = tarfile.DIRTYPE
                    archive.addfile(member)
    metadata = {
        "refs.txt": (
            b"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa refs/heads/main\n"
            b"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb refs/remotes/origin/main\n"
        ),
        "worktrees.txt": (
            b"worktree /snapshot-root\n"
            b"HEAD aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n"
            b"branch refs/heads/main\n\n"
        ),
        "status.txt": b"clean status fixture\n",
        "tracked.patch": b"literal patch fixture\n",
        "initial-verification.json": b'{"result":"verified"}\n',
    }
    for name, content in metadata.items():
        (root / name).write_bytes(content)
    manifest = {
        "schema": 1,
        "root": "/snapshot-root",
        "head": "a" * 40,
        "cachedOriginMain": "b" * 40,
        "metadataSha256": {name: hashlib.sha256(content).hexdigest() for name, content in metadata.items()},
        "entries": entries + [
            {"type": "deleted", "path": path} for path in deleted
        ],
        "archiveSha256": hashlib.sha256(archive_path.read_bytes()).hexdigest(),
    }
    (root / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


class SnapshotCliTests(unittest.TestCase):
    def test_verifies_literal_files_modes_links_and_deletion(self):
        link_mode = restored_symlink_mode()
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [
                    ("bin/run", "file", b"#!/bin/sh\nexit 0\n", 0o755, None),
                    ("docs/readme.txt", "file", b"known fixture\n", 0o644, None),
                    ("current", "symlink", b"", link_mode, "docs/readme.txt"),
                ],
                [
                    {"type": "file", "path": "bin/run", "sha256": "" , "mode": 0o755},
                    {"type": "file", "path": "docs/readme.txt", "sha256": "", "mode": 0o644},
                    {"type": "symlink", "path": "current", "target": "docs/readme.txt", "mode": link_mode},
                ],
                deleted=("removed.txt",),
            )
            manifest_path = snapshot / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["entries"][0]["sha256"] = hashlib.sha256(b"#!/bin/sh\nexit 0\n").hexdigest()
            manifest["entries"][1]["sha256"] = hashlib.sha256(b"known fixture\n").hexdigest()
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = subprocess.run(
                [sys.executable, str(CLI), str(snapshot)],
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 0, result.stderr)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["status"], "verified")
            self.assertEqual(receipt["counts"], {"file": 2, "symlink": 1, "deleted": 1})
            self.assertEqual(receipt["issues"], [])

    def run_cli(self, snapshot):
        return subprocess.run(
            [sys.executable, str(CLI), str(snapshot)],
            capture_output=True,
            text=True,
            check=False,
        )

    def update_metadata_digest(self, snapshot, name):
        manifest_path = snapshot / "manifest.json"
        manifest = json.loads(manifest_path.read_text())
        manifest["metadataSha256"][name] = hashlib.sha256((snapshot / name).read_bytes()).hexdigest()
        manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    def test_rejects_archive_digest_tampering_without_printing_payload(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [("secret.txt", "file", b"fixture secret payload", 0o600, None)],
                [{"type": "file", "path": "secret.txt", "sha256": hashlib.sha256(b"fixture secret payload").hexdigest(), "mode": 0o600}],
            )
            with (snapshot / "files.tar.gz").open("ab") as archive:
                archive.write(b"tamper")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["status"], "failed")
            self.assertEqual(receipt["archiveSha256"], hashlib.sha256((snapshot / "files.tar.gz").read_bytes()).hexdigest())
            self.assertNotIn("fixture secret payload", result.stdout + result.stderr)

    def test_corrupt_compressed_archive_returns_sanitized_json_receipt(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            payload = bytes(range(256)) * 40
            make_snapshot(
                snapshot,
                [("payload.bin", "file", payload, 0o644, None)],
                [{"type": "file", "path": "payload.bin", "sha256": hashlib.sha256(payload).hexdigest(), "mode": 0o644}],
            )
            archive_path = snapshot / "files.tar.gz"
            original_archive = archive_path.read_bytes()
            archive_path.write_bytes(original_archive[: len(original_archive) // 2])
            manifest_path = snapshot / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["archiveSha256"] = hashlib.sha256(archive_path.read_bytes()).hexdigest()
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["status"], "failed")
            self.assertEqual(receipt["issues"], ["archive decoding error"])
            self.assertEqual(result.stderr, "")

    def test_requires_and_checks_metadata_inventory_and_head_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            (snapshot / "status.txt").write_bytes(b"changed metadata fixture\n")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["issues"], ["metadata digest mismatch"])

        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            manifest_path = snapshot / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest.pop("metadataSha256")
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            (snapshot / "refs.txt").write_text(
                f"{'c' * 40} refs/heads/unrelated\n"
                f"{'b' * 40} refs/remotes/origin/main\n",
                encoding="utf-8",
            )
            manifest_path = snapshot / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["metadataSha256"]["refs.txt"] = hashlib.sha256((snapshot / "refs.txt").read_bytes()).hexdigest()
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["issues"], ["head identity mismatch"])

    def test_rejects_cached_origin_that_disagrees_with_exact_origin_main_ref(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            manifest_path = snapshot / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["cachedOriginMain"] = "c" * 40
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_head_present_only_on_unrelated_ref(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            (snapshot / "refs.txt").write_text(
                f"{'a' * 40} refs/heads/unrelated\n"
                f"{'b' * 40} refs/remotes/origin/main\n"
                f"{'c' * 40} refs/heads/main\n",
                encoding="utf-8",
            )
            self.update_metadata_digest(snapshot, "refs.txt")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_malformed_or_ambiguous_ref_inventory(self):
        bad_refs = (
            f"{'a' * 40} refs/heads/main extra\n{'b' * 40} refs/remotes/origin/main\n",
            f"{'a' * 40} refs/heads/main\n{'b' * 40} refs/remotes/origin/main\n{'c' * 40} refs/remotes/origin/main\n",
        )
        for content in bad_refs:
            with self.subTest(content=content), tempfile.TemporaryDirectory() as directory:
                snapshot = pathlib.Path(directory)
                make_snapshot(snapshot, [], [])
                (snapshot / "refs.txt").write_text(content, encoding="utf-8")
                self.update_metadata_digest(snapshot, "refs.txt")

                result = self.run_cli(snapshot)

                self.assertEqual(result.returncode, 1)
                self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_ambiguous_worktree_record_for_manifest_root(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            worktree_path = snapshot / "worktrees.txt"
            worktree_path.write_bytes(worktree_path.read_bytes() + worktree_path.read_bytes())
            self.update_metadata_digest(snapshot, "worktrees.txt")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_accepts_detached_ancillary_worktree_record(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            worktree_path = snapshot / "worktrees.txt"
            worktree_path.write_text(
                worktree_path.read_text(encoding="utf-8")
                + f"worktree /detached-checkout\nHEAD {'d' * 40}\ndetached\n\n",
                encoding="utf-8",
            )
            self.update_metadata_digest(snapshot, "worktrees.txt")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(result.stdout)["status"], "verified")

    def test_rejects_detached_manifest_root_with_sanitized_receipt(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [])
            (snapshot / "worktrees.txt").write_text(
                f"worktree /snapshot-root\nHEAD {'a' * 40}\ndetached\n\n",
                encoding="utf-8",
            )
            self.update_metadata_digest(snapshot, "worktrees.txt")

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["status"], "failed")
            self.assertEqual(receipt["issues"], ["head identity mismatch"])
            self.assertEqual(result.stderr, "")

    def test_rejects_symlink_mode_not_restored_by_platform(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [("link", "symlink", b"", 0o700, "target")],
                [{"type": "symlink", "path": "link", "target": "target", "mode": 0o700}],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_manifest_content_hash_mismatch(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [("data.txt", "file", b"literal bytes", 0o644, None)],
                [{"type": "file", "path": "data.txt", "sha256": "0" * 64, "mode": 0o644}],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_io_errors_do_not_echo_untrusted_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            secret_path = "SECRET_MARKER_" + "x" * 300
            make_snapshot(
                snapshot,
                [(secret_path, "file", b"literal bytes", 0o644, None)],
                [{"type": "file", "path": secret_path, "sha256": hashlib.sha256(b"literal bytes").hexdigest(), "mode": 0o644}],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")
            self.assertNotIn("SECRET_MARKER_", result.stdout + result.stderr)
            self.assertEqual(result.stderr, "")

    def test_rejects_manifest_path_traversal_and_duplicate_entries(self):
        for entries in (
            [{"type": "deleted", "path": "../escape"}],
            [
                {"type": "deleted", "path": "same"},
                {"type": "deleted", "path": "same"},
            ],
        ):
            with self.subTest(entries=entries), tempfile.TemporaryDirectory() as directory:
                snapshot = pathlib.Path(directory)
                make_snapshot(snapshot, [], entries)

                result = self.run_cli(snapshot)

                self.assertEqual(result.returncode, 1)
                self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_malformed_manifest_entry_type_as_json_receipt(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(snapshot, [], [{"type": [], "path": "invalid"}])

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")
            self.assertEqual(result.stderr, "")

    def test_rejects_duplicate_archive_members(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [
                    ("duplicate.txt", "file", b"literal bytes", 0o644, None),
                    ("duplicate.txt", "file", b"literal bytes", 0o644, None),
                ],
                [{"type": "file", "path": "duplicate.txt", "sha256": hashlib.sha256(b"literal bytes").hexdigest(), "mode": 0o644}],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_traversal_and_unsupported_archive_types(self):
        for member, kind in (("../escape.txt", "file"), ("folder", "directory")):
            with self.subTest(member=member), tempfile.TemporaryDirectory() as directory:
                snapshot = pathlib.Path(directory)
                safe_path = "folder" if member.endswith("/") else "safe.txt"
                make_snapshot(
                    snapshot,
                    [(member, kind, b"literal bytes", 0o644, None)],
                    [{"type": "file", "path": safe_path, "sha256": hashlib.sha256(b"literal bytes").hexdigest(), "mode": 0o644}],
                )

                result = self.run_cli(snapshot)

                self.assertEqual(result.returncode, 1)
                self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_archive_mode_mismatch(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [("mode.txt", "file", b"literal bytes", 0o755, None)],
                [{"type": "file", "path": "mode.txt", "sha256": hashlib.sha256(b"literal bytes").hexdigest(), "mode": 0o644}],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")

    def test_rejects_unsafe_symlink_parent_before_restoration(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = pathlib.Path(directory)
            make_snapshot(
                snapshot,
                [
                    ("parent", "symlink", b"", 0o777, "target"),
                    ("parent/child.txt", "file", b"literal bytes", 0o644, None),
                ],
                [
                    {"type": "symlink", "path": "parent", "target": "target", "mode": 0o777},
                    {"type": "file", "path": "parent/child.txt", "sha256": hashlib.sha256(b"literal bytes").hexdigest(), "mode": 0o644},
                ],
            )

            result = self.run_cli(snapshot)

            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["status"], "failed")


if __name__ == "__main__":
    unittest.main()
