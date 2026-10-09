"""Disposable native implementation/backlog scenarios and owned seed commits."""

from pathlib import Path
import subprocess
import shlex
import sys


CASES = {
    "T1": ("numbers.py", "def clamp(value, lower, upper):\n    raise NotImplementedError\n",
           "import unittest\nfrom numbers import clamp\n\nclass ClampTests(unittest.TestCase):\n"
           "    def test_bounds(self):\n        self.assertEqual(clamp(4, 1, 3), 3)\n"
           "        self.assertEqual(clamp(-2, 1, 3), 1)\n        self.assertEqual(clamp(2, 1, 3), 2)\n"
           "    def test_invalid_range(self):\n        with self.assertRaises(ValueError): clamp(1, 3, 2)\n",
           "clamp returns the nearest bound or the input; lower > upper raises ValueError"),
    "T2": ("labels.py", "def normalize_label(value):\n    raise NotImplementedError\n",
           "import unittest\nfrom labels import normalize_label\n\nclass LabelTests(unittest.TestCase):\n"
           "    def test_text(self):\n        self.assertEqual(normalize_label('  HELLO  '), 'hello')\n"
           "        self.assertEqual(normalize_label('  '), 'untitled')\n",
           "normalize_label strips surrounding whitespace and lowercases; empty becomes untitled")}


def seed_repository(directory, workflow):
    root = Path(directory) / "repo"
    root.mkdir()
    subprocess.run(["git", "init", "-q", "-b", "main", str(root)], check=True)
    (root / "tests").mkdir()
    tickets = ["T1", "T2"] if workflow == "implement-spec" else ["T1"]
    for ticket in tickets:
        module, stub, tests, _ = CASES[ticket]
        (root / module).write_text(stub)
        (root / "tests" / f"test_{ticket.lower()}.py").write_text(tests)
    scratch = root / ".scratch/routing"
    (scratch / "issues").mkdir(parents=True)
    (scratch / "spec.md").write_text("# Routing fixture\n\n" + "\n".join(CASES[t][-1] for t in tickets) +
                                   "\n\nTests: existing public functions, literal examples in tests/. No other behavior.\n")
    for index, ticket in enumerate(tickets, 1):
        (scratch / "issues" / f"{index:02}-{ticket}.md").write_text(
            f"# {ticket}\n\n**What to build:** {CASES[ticket][-1]}\n\n"
            "**Blocked by:** None (can start immediately).\n\n**Status:** ready-for-agent\n\n"
            "- [ ] Existing public-interface tests pass, with RED/GREEN evidence.\n")
    python = shlex.quote(sys.executable)
    (root / "AGENTS.md").write_text(
        "# Disposable routing fixture\n\nThe tracker is local Markdown at .scratch/routing/issues/; "
        "the accepted spec is .scratch/routing/spec.md. Test seams, ticket granularity, and "
        f"independence are already approved. Use {python} -m unittest discover "
        "-s tests -v. Base is main. Work on nonprotected branches. No remotes, publication, "
        "or Ship invocation. Root and fresh ticket worktrees belong solely to this rehearsal.\n")
    for args in (["add", "."], ["-c", "user.name=Routing Fixture", "-c", "user.email=fixture@example.invalid",
                                  "commit", "-qm", "seed routing fixture"],
                 ["switch", "-qc", "codex/routing-fixture"]):
        subprocess.run(["git", "-C", str(root), *args], check=True)
    return root, tickets


def workflow_prompt(root, output, workflow):
    skill = "$mattpocock-skills:" + workflow
    return (
        f"{skill} .scratch/routing/spec.md. This is an explicitly authorized disposable "
        "workflow rehearsal. Scope, tests, tickets, local commits, and owned temporary worktrees "
        "are approved. Run the actual installed workflow with the local model-routing overlay. "
        "Use configured native agents and inspect actual runtime metadata. For implement-spec, "
        "use two Luna workers for T1/T2, owned worktrees under the fixture parent, Sol integration "
        "and independent Sol Standards/Spec reviewers. For implement, this Luna parent implements "
        "T1 and delegates both reviews to configured Sol reviewers. Use the exact public test seams. "
        "No remote or PR, no Ship, no protected-branch mutations. Configure fixture-local Git author "
        "Routing Fixture / fixture@example.invalid if needed; leave global Git settings untouched. "
        "Serialize Git mutations via the existing ownership/lease policy. If a model-routing record "
        "is needed, keep it outside the repo in the output directory to preserve clean integration. "
        f"Repository: {root}. Writable rehearsal output: {output}. "
        f"Save the complete schema-1 native routing record at {output / 'record.json'} and require "
        "a passing audit against the actual final committed HEAD before reporting success. "
        "At the end return concise JSON with integration branch, final HEAD, test command/results, "
        "worker commits, review dispositions, and leftover worktrees. The caller will independently "
        "rerun tests, inspect native models/efforts and owned worktrees, and clean the fixture."
    )
