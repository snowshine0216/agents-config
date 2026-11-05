"""Local retirement must preserve bytes and never cross an owned path boundary."""

import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest import mock


SCRIPT = Path(__file__).resolve().parents[2] / "scripts/local_matt_migration.py"
SPEC = importlib.util.spec_from_file_location("local_matt_migration", SCRIPT)
migration = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(migration)


class LocalMigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / "home"
        self.home.mkdir()
        self.archive = self.root / "offline"

    def preserve(self):
        return migration.preserve(self.home, self.archive, [".agents/skills", ".codex/config.toml"])

    def fixture(self):
        skills = self.home / ".agents/skills"
        skills.mkdir(parents=True)
        (skills / "legacy").mkdir(mode=0o750)
        script = skills / "legacy/run"
        script.write_bytes(b"#!/bin/sh\nexit 0\n")
        script.chmod(0o751)
        os.symlink("legacy", skills / "alias")
        os.symlink(str(self.root / "foreign"), skills / "foreign")
        (self.home / ".codex").mkdir()
        (self.home / ".codex/config.toml").write_bytes(b"secret = 'private'\n")
        return skills

    def test_round_trip_bytes_modes_links_and_foreign_state(self):
        self.fixture()
        manifest = self.preserve()
        fixture = self.root / "restore"
        fixture.mkdir()
        unrelated = fixture / "project-change"
        unrelated.write_text("keep later work")
        migration.restore_fixture(self.archive, fixture)
        self.assertEqual(migration.verify_tree(fixture, manifest), [])
        self.assertEqual(unrelated.read_text(), "keep later work")
        self.assertEqual(os.readlink(fixture / ".agents/skills/foreign"), str(self.root / "foreign"))
        self.assertEqual((self.archive / "payload/.codex/config.toml").stat().st_mode & 0o777, 0o600)

    def test_corrupt_payload_rejected_before_restore(self):
        self.fixture()
        self.preserve()
        (self.archive / "payload/.agents/skills/legacy/run").write_bytes(b"corrupted")
        fixture = self.root / "restore"
        with self.assertRaisesRegex(ValueError, "preservation mismatch"):
            migration.restore_fixture(self.archive, fixture)
        self.assertFalse(fixture.exists())

    def test_restore_refuses_existing_owned_file_and_symlink_parent(self):
        self.fixture()
        self.preserve()
        fixture = self.root / "restore"
        fixture.mkdir()
        outside = self.root / "outside"
        outside.mkdir()
        os.symlink(outside, fixture / ".agents")
        with self.assertRaisesRegex(ValueError, "symlink parent"):
            migration.restore_fixture(self.archive, fixture)
        self.assertEqual(list(outside.iterdir()), [])

    def test_manifest_path_traversal_rejected(self):
        self.fixture()
        self.preserve()
        path = self.archive / "local-manifest.json"
        manifest = json.loads(path.read_text())
        manifest["entries"][0]["path"] = "../escape"
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, "unsafe path"):
            migration.restore_fixture(self.archive, self.root / "restore")

    def test_workflow_leaves_tool_selection_to_the_task_and_keeps_other_sections(self):
        original = "## Engineering Defaults\nkeep\n## Workflow\nold stages\n## Operating Rules\nretain\n"
        updated = migration.adapt_steering(original)
        self.assertIn("best fit the task and repository", updated)
        self.assertNotIn("mattpocock-skills", updated)
        self.assertNotIn("worktree ownership", updated)
        self.assertNotIn("$ship", updated)
        self.assertNotIn("Explicit Ship", updated)
        self.assertNotIn("stage-done", updated)
        self.assertIn("## Engineering Defaults\nkeep", updated)
        self.assertIn("## Operating Rules\nretain", updated)

    def deployment_fixture(self, config_text=None, missing_steering=None,
                           skills_parent=True, steering_text=None,
                           existing_ship_wrapper=False):
        self.fixture()
        if config_text is not None:
            (self.home / ".codex/config.toml").write_text(config_text)
        for relative in [".codex/AGENTS.md", ".claude/CLAUDE.md"]:
            path = self.home / relative
            path.parent.mkdir(exist_ok=True)
            if relative != missing_steering:
                path.write_text(steering_text or "## Workflow\nold\n## Operating Rules\nretained\n")
        if skills_parent:
            (self.home / ".claude/skills").mkdir(parents=True)
            if existing_ship_wrapper:
                wrapper = self.home / ".claude/skills/ship"
                wrapper.mkdir()
                (wrapper / "SKILL.md").write_text("archived Ship wrapper")
        native = self.home / ".codex/plugins/cache/mattpocock/mattpocock-skills/1.3.1"
        native.mkdir(parents=True)
        (native / "SKILL.md").write_text("upstream original")
        resources = [".agents/skills", ".codex/AGENTS.md", ".codex/config.toml", ".claude/CLAUDE.md", ".claude/skills"]
        migration.preserve(self.home, self.archive, resources)
        inventory = self.root / "inventory.json"
        inventory.write_text(json.dumps({"retiredPackages": ["legacy"]}))
        return inventory, native

    def test_deploy_preserves_foreign_path_and_native_plugin_without_ship(self):
        inventory, native = self.deployment_fixture()
        original = migration.plugin_inventory(native)
        receipt = migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(migration.plugin_inventory(native), original)
        self.assertTrue(receipt["codexPluginPristine"])
        self.assertFalse((self.home / ".agents/skills/legacy").exists())
        self.assertEqual(os.readlink(self.home / ".agents/skills/foreign"), str(self.root / "foreign"))
        self.assertFalse((self.home / ".agents/skills/ship").exists())
        self.assertFalse((self.home / ".claude/skills/ship").exists())
        for relative in [".codex/AGENTS.md", ".claude/CLAUDE.md"]:
            self.assertNotIn("$ship", (self.home / relative).read_text())

    def test_deploy_retires_preserved_existing_claude_ship_wrapper(self):
        inventory, _native = self.deployment_fixture(existing_ship_wrapper=True)
        wrapper = self.home / ".claude/skills/ship"

        receipt = migration.deploy(self.home, self.archive, inventory)

        self.assertFalse(wrapper.exists())
        self.assertIn(".claude/skills/ship", receipt["retiredBindings"])

    def test_concurrent_steering_change_stops_before_any_retirement(self):
        inventory, native = self.deployment_fixture()
        steering = self.home / ".claude/CLAUDE.md"
        steering.write_text("concurrent owner edit")
        with self.assertRaisesRegex(ValueError, "live resource changed"):
            migration.deploy(self.home, self.archive, inventory)
        self.assertTrue((self.home / ".agents/skills/legacy").exists())
        self.assertEqual(steering.read_text(), "concurrent owner edit")

    def test_foreign_owned_name_rejected_before_retirement(self):
        inventory, native = self.deployment_fixture()
        path = self.home / ".claude/skills/legacy"
        path.symlink_to(self.root / "foreign")
        with self.assertRaisesRegex(ValueError, "foreign binding"):
            migration.deploy(self.home, self.archive, inventory)
        self.assertTrue((self.home / ".agents/skills/legacy").exists())

    def test_archive_home_mismatch_rejected(self):
        inventory, native = self.deployment_fixture()
        path = self.archive / "local-manifest.json"
        manifest = json.loads(path.read_text())
        manifest["home"] = str(self.root / "other-owner")
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, "archive home mismatch"):
            migration.deploy(self.home, self.archive, inventory)
        self.assertTrue((self.home / ".agents/skills/legacy").exists())

    def test_portable_native_disabled_config_reader(self):
        text = '[plugins."matt"]\nenabled = true\n[[skills.config]]\npath = "/local/one"\nenabled = false\n[[skills.config]]\npath = "/local/two"\nenabled = true\n'
        self.assertEqual(migration.disabled_skill_paths(text), {"/local/one"})

    def home_state(self):
        return [migration.describe(path, self.home) for path in migration.walk(self.home)]

    def test_inline_array_disabled_paths_use_actual_toml(self):
        text = '[skills]\nconfig = [{path="/local/legacy/SKILL.md", enabled=false}]\n'
        self.assertEqual(migration.disabled_skill_paths(text), {"/local/legacy/SKILL.md"})

    def test_inline_array_needing_extension_refuses_before_any_mutation(self):
        text = '[skills]\nconfig = [{path="/foreign/utility/SKILL.md", enabled=false}]\n'
        inventory, native = self.deployment_fixture(text)
        before = self.home_state()
        with self.assertRaisesRegex(ValueError, "cannot safely extend"):
            migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(self.home_state(), before)

    def test_complete_inline_array_deploy_keeps_config_bytes(self):
        target = str(self.home / ".agents/skills/legacy/SKILL.md")
        text = '[skills]\nconfig = [{path=' + json.dumps(target) + ', enabled=false}]\n'
        inventory, native = self.deployment_fixture(text)
        receipt = migration.deploy(self.home, self.archive, inventory)
        self.assertEqual((self.home / ".codex/config.toml").read_text(), text)
        self.assertEqual(receipt["retiredBindings"], [".agents/skills/legacy"])

    def test_malformed_config_refuses_before_any_mutation(self):
        inventory, native = self.deployment_fixture('[skills]\nconfig = [{path="unterminated}]\n')
        before = self.home_state()
        with self.assertRaisesRegex(ValueError, "invalid TOML"):
            migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(self.home_state(), before)

    def test_missing_toml_parser_refuses_before_any_mutation(self):
        inventory, native = self.deployment_fixture()
        before = self.home_state()
        with mock.patch("importlib.import_module", side_effect=ModuleNotFoundError):
            with self.assertRaisesRegex(ValueError, "TOML parser unavailable"):
                migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(self.home_state(), before)

    def assert_deployment_refuses_unchanged(self, inventory, message):
        before = self.home_state()
        with self.assertRaisesRegex(ValueError, message):
            migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(self.home_state(), before)

    def test_missing_codex_steering_refuses_before_any_mutation(self):
        inventory, native = self.deployment_fixture(missing_steering=".codex/AGENTS.md")
        self.assert_deployment_refuses_unchanged(inventory, "unsupported steering layout")

    def test_missing_claude_steering_refuses_before_any_mutation(self):
        inventory, native = self.deployment_fixture(missing_steering=".claude/CLAUDE.md")
        self.assert_deployment_refuses_unchanged(inventory, "unsupported steering layout")

    def test_deploy_succeeds_without_claude_skills_parent(self):
        inventory, native = self.deployment_fixture(skills_parent=False)
        receipt = migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(receipt["retiredBindings"], [".agents/skills/legacy"])
        self.assertFalse((self.home / ".claude/skills").exists())

    def test_steering_without_workflow_refuses_before_any_mutation(self):
        inventory, native = self.deployment_fixture(steering_text="## Engineering Defaults\nretain\n")
        self.assert_deployment_refuses_unchanged(inventory, "expected one Workflow section")

    def test_deploy_keeps_existing_skill_directory_empty(self):
        inventory, native = self.deployment_fixture()
        receipt = migration.deploy(self.home, self.archive, inventory)
        self.assertEqual(receipt["retiredBindings"], [".agents/skills/legacy"])
        self.assertEqual(list((self.home / ".claude/skills").iterdir()), [])

    def test_credential_files_excluded_with_disclosure(self):
        skills = self.fixture()
        (skills / "legacy/.env").write_text("private")
        manifest = self.preserve()
        self.assertEqual(manifest["excludedCredentialPaths"], [".agents/skills/legacy/.env"])
        self.assertFalse((self.archive / "payload/.agents/skills/legacy/.env").exists())


if __name__ == "__main__":
    unittest.main()
