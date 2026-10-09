"""Composition with the portable migration merged in PR #8."""

from pathlib import Path
import sys
import tempfile
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from local_matt_migration import adapt_steering, prepare_codex_config
from model_routing.install import merge_defaults, merge_instructions


class MigrationCompatibilityTests(unittest.TestCase):
    def test_config_updates_compose_in_both_orders(self):
        original = 'model = "gpt-6.1-sol"\n[features]\njs_repl = false\n[[skills.config]]\npath = "/existing/disabled/SKILL.md"\nenabled = false\n'
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary)
            migration_first = merge_defaults(prepare_codex_config(original, home, {"old-route"}))
            routing_first = prepare_codex_config(merge_defaults(original), home, {"old-route"})
            self.assertEqual(tomllib.loads(migration_first), tomllib.loads(routing_first))
            parsed = tomllib.loads(routing_first)
            self.assertEqual(parsed["agents"]["default_subagent_model"], "gpt-6.1-sol")
            self.assertEqual(parsed["features"], {"js_repl": False})
            self.assertEqual({v["path"] for v in parsed["skills"]["config"]},
                             {"/existing/disabled/SKILL.md", str(home / ".agents/skills/old-route/SKILL.md")})

    def test_steering_reconciliation_keeps_the_owned_model_pointer(self):
        pointer = (ROOT / "codex/model-routing-instructions.md").read_text()
        original = "# AGENTS\n## Workflow\nOld workflow\n## Operating Rules\nKeep authority\n"
        before = merge_instructions(original, pointer)
        with tempfile.TemporaryDirectory() as temporary:
            migrated = adapt_steering(before, Path(temporary))
            self.assertIn(pointer.strip(), migrated)
            self.assertEqual(merge_instructions(migrated, pointer), migrated)

    def test_active_role_sources_and_rehearsals_have_no_host_specific_paths(self):
        paths = list((ROOT / "codex/agents").glob("*.toml"))
        paths += [ROOT / "codex/model-routing-instructions.md",
                  ROOT / "scripts/model_routing/fixtures.py",
                  ROOT / "scripts/rehearse-model-workflow.py"]
        for path in paths:
            with self.subTest(path=path.name):
                self.assertNotIn("/Users/snow", path.read_text())
                self.assertNotIn("/opt/homebrew", path.read_text())


if __name__ == "__main__":
    unittest.main()
