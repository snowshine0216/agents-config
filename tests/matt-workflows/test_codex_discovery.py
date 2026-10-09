import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "rehearse-codex-discovery.py"
spec = importlib.util.spec_from_file_location("rehearse_codex_discovery", SCRIPT)
discovery = importlib.util.module_from_spec(spec)
spec.loader.exec_module(discovery)


class CodexDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.home_patch = patch.object(discovery.Path, "home", return_value=self.root)
        self.home_patch.start()
        self.addCleanup(self.home_patch.stop)
        self.env_patch = patch.dict(os.environ, {}, clear=True)
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)

    def paths(self, overlay):
        return {entry["path"] for entry in discovery.tomllib.loads(overlay)["skills"]["config"]}

    def test_overlay_uses_actual_home_and_retains_prior_disabled_paths(self):
        config = self.root / ".codex" / "config.toml"
        config.parent.mkdir()
        config.write_text('[[skills.config]]\npath="/old/disabled/SKILL.md"\nenabled=false\n'
                          '[[skills.config]]\npath="/active/SKILL.md"\nenabled=true\n')
        paths = self.paths(discovery.disabled_overlay(["implement", "stage-done"]))
        self.assertEqual(paths, {"/old/disabled/SKILL.md",
                                 str(self.root / ".agents/skills/implement/SKILL.md"),
                                 str(self.root / ".agents/skills/stage-done/SKILL.md")})

    def test_overlay_honors_configured_runtime_roots(self):
        codex_root = self.root / "custom-codex"
        codex_root.mkdir()
        (codex_root / "config.toml").write_text('[[skills.config]]\npath="/kept/SKILL.md"\nenabled=false\n')
        agent_root = self.root / "custom-agents"
        with patch.dict(os.environ, {"CODEX_HOME": str(codex_root), "AGENT_CONFIG_ROOT": str(agent_root)}):
            paths = self.paths(discovery.disabled_overlay(["implement"]))
        self.assertEqual(paths, {"/kept/SKILL.md", str(agent_root / "skills/implement/SKILL.md")})

    def test_missing_user_config_does_not_fabricate_prior_disabled_paths(self):
        paths = self.paths(discovery.disabled_overlay(["implement"]))
        self.assertEqual(paths, {str(self.root / ".agents/skills/implement/SKILL.md")})

    def test_overlay_encodes_paths_without_breaking_toml(self):
        codex_root = self.root / ".codex"
        codex_root.mkdir()
        disabled = '/a/quoted "path"/SKILL.md'
        (codex_root / "config.toml").write_text(
            f'[[skills.config]]\npath={json.dumps(disabled)}\nenabled=false\n')
        self.assertIn(disabled, self.paths(discovery.disabled_overlay([])))


if __name__ == "__main__":
    unittest.main()
