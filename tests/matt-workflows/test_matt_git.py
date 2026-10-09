import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import shlex
from concurrent.futures import ThreadPoolExecutor
import unittest


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "matt_git.py"


def git(checkout, *args):
    return subprocess.run(["git", "-C", str(checkout), *args], text=True,
                          capture_output=True, check=True).stdout.strip()


class MattGitTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="matt-git-fixture-",
                                                dir=Path(__file__).parent)
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "repo"
        subprocess.run(["git", "init", "-b", "main", str(self.root)],
                       check=True, capture_output=True)
        git(self.root, "config", "user.name", "Fixture User")
        git(self.root, "config", "user.email", "fixture@example.invalid")
        (self.root / "base.txt").write_bytes(b"base\n")
        git(self.root, "add", "base.txt")
        git(self.root, "commit", "-m", "base")
        self.common = (self.root / git(self.root, "rev-parse", "--git-common-dir")).resolve()

    def call(self, command, checkout=None, owner="coordinator", run_id="run1", *extra):
        checkout = checkout or self.root
        result = subprocess.run([sys.executable, str(SCRIPT), command,
                                 "--checkout", str(checkout), "--owner", owner,
                                 "--run-id", run_id, *extra], text=True,
                                capture_output=True)
        try:
            receipt = json.loads(result.stdout)
        except json.JSONDecodeError:
            self.fail(f"invalid receipt: {result.stdout!r} {result.stderr!r}")
        self.assertEqual(receipt["schema"], 1)
        return result.returncode, receipt

    def ok(self, command, checkout=None, owner="coordinator", run_id="run1", *extra):
        code, receipt = self.call(command, checkout, owner, run_id, *extra)
        self.assertEqual(code, 0, receipt)
        return receipt

    def fails(self, command, checkout=None, owner="coordinator", run_id="run1", *extra):
        code, receipt = self.call(command, checkout, owner, run_id, *extra)
        self.assertNotEqual(code, 0, receipt)
        self.assertRegex(receipt["code"], r"^[A-Z_]+$")
        return receipt

    def start(self):
        return self.ok("start", None, "coordinator", "run1", "--integration",
                       "integration/run1", "--base", "main")

    def create(self, ticket, owner, branch, path):
        return self.ok("create", None, "coordinator", "run1", "--ticket", ticket,
                       "--worker-owner", owner, "--branch", branch,
                       "--path", str(path))

    def wrapper_git(self, checkout, owner, *args):
        return self.ok("run", checkout, owner, "run1", "--", "git", *args)

    def test_three_tickets_integrate_and_cleanup_exact_worktrees(self):
        self.start()
        self.assertEqual(git(self.root, "branch", "--show-current"), "integration/run1")
        self.assertEqual(self.start()["status"], "ready")
        a, b, c = (Path(self.temp.name) / name for name in ("a", "b", "c"))
        self.create("T1", "alice", "ticket/a", a)
        self.create("T2", "bob", "ticket/b", b)
        self.assertEqual(git(a, "rev-parse", "--git-common-dir"), str(self.common))
        self.assertEqual(git(b, "rev-parse", "--git-common-dir"), str(self.common))
        (a / "a.txt").write_bytes(b"alice\n")
        (b / "b.txt").write_bytes(b"bob\n")
        self.wrapper_git(a, "alice", "add", "a.txt")
        self.wrapper_git(b, "bob", "add", "b.txt")
        self.wrapper_git(a, "alice", "commit", "-m", "alice")
        self.wrapper_git(b, "bob", "commit", "-m", "bob")
        a_head = git(a, "rev-parse", "HEAD")
        b_head = git(b, "rev-parse", "HEAD")
        self.assertEqual(self.ok("finish", a, "alice")["commit"], a_head)
        self.assertEqual(self.ok("finish", b, "bob")["commit"], b_head)
        self.assertEqual(self.ok("finish", a, "alice")["commit"], a_head)
        self.fails("run", a, "alice", "run1", "--", "git", "add", "a.txt")
        self.wrapper_git(self.root, "coordinator", "merge", "--no-ff", "ticket/a")
        self.wrapper_git(self.root, "coordinator", "merge", "--no-ff", "ticket/b")
        self.create("T3", "carol", "ticket/c", c)
        self.assertEqual((c / "a.txt").read_bytes(), b"alice\n")
        self.assertEqual((c / "b.txt").read_bytes(), b"bob\n")
        (c / "c.txt").write_bytes(b"dependent\n")
        self.wrapper_git(c, "carol", "add", "c.txt")
        self.wrapper_git(c, "carol", "commit", "-m", "carol")
        self.ok("finish", c, "carol")
        self.wrapper_git(self.root, "coordinator", "merge", "--no-ff", "ticket/c")
        for path in (a, b, c):
            self.ok("remove", None, "coordinator", "run1", "--path", str(path))
            self.assertFalse(path.exists())
            self.assertEqual(self.ok("remove", None, "coordinator", "run1",
                                     "--path", str(path))["status"], "removed")
        self.assertEqual(self.ok("close")["status"], "closed")
        self.assertEqual(self.ok("close")["status"], "closed")
        self.assertEqual((self.root / "c.txt").read_bytes(), b"dependent\n")
        self.assertEqual(set(git(self.root, "branch", "--list").replace("*", "").split()),
                         {"main", "integration/run1", "ticket/a", "ticket/b", "ticket/c"})
        self.assertEqual(len(git(self.root, "worktree", "list", "--porcelain").split("worktree ")) - 1, 1)

    def test_ownership_and_mutation_denials(self):
        self.start()
        a = Path(self.temp.name) / "a"
        self.create("T1", "alice", "ticket/a", a)
        self.fails("run", self.root, "alice", "run1", "--", "git", "add", "base.txt")
        self.fails("run", a, "bob", "run1", "--", "git", "add", "base.txt")
        self.fails("run", a, "alice", "wrong", "--", "git", "add", "base.txt")
        self.fails("run", a, "alice", "run1", "--", "sh", "-c", "true")
        for args in (("push",), ("switch", "main"), ("reset", "--hard"),
                     ("merge", "main"), ("-C", str(self.root), "status"),
                     ("-c", "core.editor=true", "status"),
                     ("--git-dir", str(self.common), "status"),
                     ("commit", "--amend", "-m", "bad")):
            self.fails("run", a, "alice", "run1", "--", "git", *args)
        self.fails("run", self.root, "coordinator", "run1", "--", "git", "merge", "ticket/a")
        self.fails("run", self.root, "coordinator", "run1", "--", "git", "merge", "deadbeef")
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "bob", "--branch", "ticket/a",
                   "--path", str(Path(self.temp.name) / "b"))
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "bob", "--branch", "ticket/b", "--path", str(a))
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "alice", "--branch", "ticket/b",
                   "--path", str(Path(self.temp.name) / "b"))
        self.fails("close")
        self.assertEqual(git(a, "branch", "--show-current"), "ticket/a")

    def test_start_guards_foreign_worktrees_and_protected_refs(self):
        foreign = Path(self.temp.name) / "foreign"
        git(self.root, "worktree", "add", "-b", "foreign", str(foreign), "main")
        self.fails("start", None, "coordinator", "run1", "--integration", "main", "--base", "main")
        self.fails("start", None, "coordinator", "run1", "--integration", "master", "--base", "main")
        self.fails("start", None, "coordinator", "run1", "--integration", "m2021", "--base", "main")
        git(self.root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk")
        self.fails("start", None, "coordinator", "run1", "--integration", "trunk", "--base", "main")
        git(self.root, "symbolic-ref", "refs/remotes/upstream/HEAD", "refs/remotes/upstream/develop")
        self.fails("start", None, "coordinator", "run1", "--integration", "develop", "--base", "main")
        (self.common / "qa-writer-lease").mkdir()
        self.fails("start", None, "coordinator", "run1", "--integration", "integration/run1", "--base", "main")
        (self.common / "qa-writer-lease").rmdir()
        self.start()
        self.fails("start", None, "another", "run2", "--integration", "integration/run2", "--base", "main")
        nested = foreign / "nested"
        self.fails("create", None, "coordinator", "run1", "--ticket", "T1",
                   "--worker-owner", "alice", "--branch", "ticket/a",
                   "--path", str(nested))
        self.assertFalse(nested.exists())
        self.assertEqual((foreign / "base.txt").read_bytes(), b"base\n")
        self.assertIn(str(foreign), git(self.root, "worktree", "list", "--porcelain"))
        self.ok("close")
        self.assertTrue(foreign.exists())

    def test_cleanup_rejects_unmerged_dirty_and_drifted_workers(self):
        self.start()
        a = Path(self.temp.name) / "a"
        self.create("T1", "alice", "ticket/a", a)
        (a / "a.txt").write_bytes(b"first\n")
        self.wrapper_git(a, "alice", "add", "a.txt")
        self.wrapper_git(a, "alice", "commit", "-m", "first")
        head = self.ok("finish", a, "alice")["commit"]
        self.fails("remove", None, "coordinator", "run1", "--path", str(a))
        (a / "dirty.txt").write_bytes(b"dirty\n")
        self.fails("remove", None, "coordinator", "run1", "--path", str(a))
        (a / "dirty.txt").unlink()
        git(a, "switch", "main")
        self.fails("remove", None, "coordinator", "run1", "--path", str(a))
        git(a, "switch", "ticket/a")
        self.wrapper_git(self.root, "coordinator", "merge", "ticket/a")
        self.assertEqual(git(a, "rev-parse", "HEAD"), head)
        self.ok("remove", None, "coordinator", "run1", "--path", str(a))
        self.ok("close")

    def test_existing_record_branch_path_and_changed_checkout_are_rejected(self):
        self.start()
        a = Path(self.temp.name) / "a"
        self.create("T1", "alice", "ticket/a", a)
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "bob", "--branch", "ticket/a",
                   "--path", str(Path(self.temp.name) / "b"))
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "bob", "--branch", "ticket/b", "--path", str(a))
        self.fails("finish", Path(self.temp.name) / "missing", "alice")
        git(self.root, "switch", "main")
        self.fails("create", None, "coordinator", "run1", "--ticket", "T2",
                   "--worker-owner", "bob", "--branch", "ticket/b",
                   "--path", str(Path(self.temp.name) / "b"))
        git(self.root, "switch", "integration/run1")
        self.assertEqual(git(a, "branch", "--show-current"), "ticket/a")

    def test_argument_errors_and_unknown_records_have_sanitized_receipts(self):
        receipt = self.fails("start")
        self.assertEqual(receipt["code"], "INVALID_ARGUMENT")
        self.fails("run", self.root, "coordinator", "run1", "--", "git", "add", "base.txt")
        self.fails("finish", self.root, "coordinator")
        self.assertEqual((self.root / "base.txt").read_bytes(), b"base\n")

    def test_failed_record_write_reports_exact_setup_leftovers(self):
        records = self.common / "matt-runs"
        records.mkdir()
        records.chmod(0o500)
        try:
            receipt = self.fails("start", None, "coordinator", "run1",
                                 "--integration", "integration/run1", "--base", "main")
        finally:
            records.chmod(0o700)
        self.assertEqual(receipt["code"], "RECORD_WRITE_FAILED")
        self.assertEqual(receipt["leftovers"], [{"branch": "integration/run1",
                                                 "checkout": str(self.root.resolve())}])
        self.assertEqual(git(self.root, "branch", "--show-current"), "integration/run1")
        self.assertFalse((records / "run1.json").exists())

    def test_start_accepts_exact_base_commit_and_rejects_option_base(self):
        base = git(self.root, "rev-parse", "HEAD")
        self.fails("start", None, "coordinator", "run1", "--integration",
                   "integration/run1", "--base=--help")
        self.ok("start", None, "coordinator", "run1", "--integration",
                "integration/run1", "--base", base)
        self.assertEqual(git(self.root, "rev-parse", "HEAD"), base)

    def test_nested_remote_default_branch_is_protected(self):
        git(self.root, "symbolic-ref", "refs/remotes/origin/HEAD",
            "refs/remotes/origin/release/2026")
        self.fails("start", None, "coordinator", "run1", "--integration",
                   "release/2026", "--base", "main")
        self.assertEqual(git(self.root, "branch", "--show-current"), "main")

    def test_create_refuses_existing_broken_symlink_literal_path(self):
        self.start()
        target = Path(self.temp.name) / "missing-target"
        alias = Path(self.temp.name) / "existing-alias"
        alias.symlink_to(target)
        self.fails("create", None, "coordinator", "run1", "--ticket", "T1",
                   "--worker-owner", "alice", "--branch", "ticket/a",
                   "--path", str(alias))
        self.assertTrue(alias.is_symlink())
        self.assertFalse(target.exists())

    def test_remove_retries_after_record_write_failure_without_foreign_cleanup(self):
        self.start()
        worker = Path(self.temp.name) / "worker"
        self.create("T1", "alice", "ticket/a", worker)
        (worker / "a.txt").write_bytes(b"owned\n")
        self.wrapper_git(worker, "alice", "add", "a.txt")
        self.wrapper_git(worker, "alice", "commit", "-m", "owned")
        ready_commit = self.ok("finish", worker, "alice")["commit"]
        self.wrapper_git(self.root, "coordinator", "merge", "ticket/a")
        records = self.common / "matt-runs"
        records.chmod(0o500)
        try:
            receipt = self.fails("remove", None, "coordinator", "run1",
                                 "--path", str(worker))
        finally:
            records.chmod(0o700)
        self.assertEqual(receipt["code"], "RECORD_WRITE_FAILED")
        self.assertFalse(worker.exists())
        self.assertNotIn(str(worker.resolve()), git(self.root, "worktree", "list", "--porcelain"))
        self.assertEqual(git(self.root, "rev-parse", "refs/heads/ticket/a"), ready_commit)
        worker.mkdir()
        (worker / "foreign.txt").write_bytes(b"foreign\n")
        self.fails("remove", None, "coordinator", "run1", "--path", str(worker))
        self.assertEqual((worker / "foreign.txt").read_bytes(), b"foreign\n")
        (worker / "foreign.txt").unlink()
        worker.rmdir()
        foreign = Path(self.temp.name) / "foreign"
        git(self.root, "worktree", "add", str(foreign), "ticket/a")
        self.fails("remove", None, "coordinator", "run1", "--path", str(worker))
        self.assertEqual((foreign / "a.txt").read_bytes(), b"owned\n")
        git(self.root, "worktree", "remove", str(foreign))
        git(self.root, "branch", "-f", "ticket/a", "main")
        self.fails("remove", None, "coordinator", "run1", "--path", str(worker))
        git(self.root, "branch", "-f", "ticket/a", ready_commit)
        integrated_head = git(self.root, "rev-parse", "HEAD")
        git(self.root, "reset", "--hard", "main")
        self.fails("remove", None, "coordinator", "run1", "--path", str(worker))
        git(self.root, "reset", "--hard", integrated_head)
        self.assertEqual(self.ok("remove", None, "coordinator", "run1",
                                 "--path", str(worker))["status"], "removed")
        self.ok("close")

    def test_create_record_failure_reports_worktree_and_branch(self):
        self.start()
        path = Path(self.temp.name) / "worker"
        records = self.common / "matt-runs"
        records.chmod(0o500)
        try:
            receipt = self.fails("create", None, "coordinator", "run1",
                                 "--ticket", "T1", "--worker-owner", "alice",
                                 "--branch", "ticket/a", "--path", str(path))
        finally:
            records.chmod(0o700)
        self.assertEqual(receipt["code"], "RECORD_WRITE_FAILED")
        self.assertEqual(receipt["leftovers"], [{"branch": "ticket/a",
                                                 "checkout": str(path.resolve())}])
        self.assertEqual((path / "base.txt").read_bytes(), b"base\n")
        self.assertIn(str(path.resolve()), git(self.root, "worktree", "list", "--porcelain"))
        record = json.loads((records / "run1.json").read_text())
        self.assertEqual(record["workers"], {})

    def test_concurrent_wrapper_commits_serialize_common_hook(self):
        self.start()
        a, b = (Path(self.temp.name) / name for name in ("a", "b"))
        self.create("T1", "alice", "ticket/a", a)
        self.create("T2", "bob", "ticket/b", b)
        with ThreadPoolExecutor(max_workers=2) as pool:
            writes = [pool.submit((path / name).write_bytes, content)
                      for path, name, content in ((a, "a.txt", b"parallel a\n"),
                                                  (b, "b.txt", b"parallel b\n"))]
            for write in writes:
                self.assertGreater(write.result(), 0)
        self.wrapper_git(a, "alice", "add", "a.txt")
        self.wrapper_git(b, "bob", "add", "b.txt")
        marker = self.common / "hook-active"
        hook = self.common / "hooks" / "pre-commit"
        hook.write_text("#!/bin/sh\nmkdir " + shlex.quote(str(marker)) +
                        " || exit 17\nsleep 0.5\nrmdir " +
                        shlex.quote(str(marker)) + "\n")
        hook.chmod(0o755)
        commands = [[sys.executable, str(SCRIPT), "run", "--checkout", str(path),
                     "--owner", owner, "--run-id", "run1", "--", "git",
                     "commit", "-m", owner]
                    for path, owner in ((a, "alice"), (b, "bob"))]
        processes = [subprocess.Popen(command, text=True, stdout=subprocess.PIPE,
                                      stderr=subprocess.PIPE) for command in commands]
        results = [process.communicate(timeout=10) for process in processes]
        self.assertEqual([process.returncode for process in processes], [0, 0], results)
        self.assertFalse(marker.exists())
        self.assertEqual((a / "a.txt").read_bytes(), b"parallel a\n")
        self.assertEqual((b / "b.txt").read_bytes(), b"parallel b\n")


if __name__ == "__main__":
    unittest.main()
