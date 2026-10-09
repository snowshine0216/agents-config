#!/usr/bin/env python3
"""Ask real Codex for a metadata-only catalog inside an owned restored fixture."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
try:
    import tomllib
except ModuleNotFoundError:
    import tomli as tomllib


SCRIPT = Path(__file__).with_name("verify-legacy-restore.py")
spec = __import__("importlib.util", fromlist=["spec_from_file_location"])
module_spec = spec.spec_from_file_location("verify_legacy_restore", SCRIPT)
restore = spec.module_from_spec(module_spec)
module_spec.loader.exec_module(restore)


def disabled_overlay(names):
    codex_root = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
    agents_root = Path(os.environ.get("AGENT_CONFIG_ROOT", Path.home() / ".agents"))
    config_path = codex_root / "config.toml"
    config = tomllib.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}
    prior = config.get("skills", {}).get("config", [])
    disabled = {item["path"] for item in prior if item.get("enabled") is False}
    disabled.update(str(agents_root / "skills" / name / "SKILL.md") for name in names)
    entries = ", ".join(f'{{ path = {json.dumps(path)}, enabled = false }}' for path in sorted(disabled))
    return "skills.config=[" + entries + "]"


def prompt(fixture):
    return (
        "$implement $stage-done. This is a read-only restoration catalog test. "
        "These two explicit selections are for metadata inspection only. Do not execute a workflow, "
        "or edit anything. Inspect only skill metadata already available to this Codex invocation. "
        "Return one JSON object with keys implement, stage-done, implement-spec. "
        "Each value must have available (boolean) and source (absolute SKILL.md path or null). "
        "Use the actual catalog exposed to you, not filesystem search or inference. "
        f"The fixture root is {fixture}."
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("draft", type=Path)
    args = parser.parse_args()
    args.draft.mkdir(parents=True, exist_ok=True)
    receipt_path = args.draft / "discovery-receipt.json"
    with tempfile.TemporaryDirectory(prefix="codex-legacy-catalog-", dir=args.draft) as temporary:
        fixture = Path(temporary)
        archive = args.archive.resolve()
        original = fixture / ".agents"
        restore.restore_original(archive, original)
        restore.restore_runtime(archive, fixture / "runtime-before")
        subprocess.run(["git", "init", "-q", str(fixture)], check=True, capture_output=True)
        names = [p.name for p in (original / "skills").iterdir() if (p / "SKILL.md").is_file()]
        command = ["codex", "exec", "--json", "--ephemeral", "--skip-git-repo-check",
                   "-s", "read-only", "-C", str(fixture),
                   "-c", 'plugins."mattpocock-skills@mattpocock".enabled=false',
                   "-c", disabled_overlay(names),
                   "-o", str(args.draft / "discovery-response.txt"), "-"]
        with (args.draft / "discovery-events.jsonl").open("w") as events, \
             (args.draft / "discovery-stderr.log").open("w") as stderr:
            completed = subprocess.run(command, input=prompt(fixture), text=True,
                                       stdout=events, stderr=stderr, timeout=240)
        response = json.loads((args.draft / "discovery-response.txt").read_text(encoding="utf-8"))
        expected = {name: str(original / "skills" / name / "SKILL.md")
                    for name in ("implement", "stage-done")}
        passed = completed.returncode == 0 and all(
            response.get(name, {}).get("available") is True
            and Path(response[name]["source"]).resolve() == Path(path).resolve()
            for name, path in expected.items())
        passed = passed and response.get("implement-spec") == {"available": False, "source": None}
        receipt = {"schema": 1, "status": "verified" if passed else "failed",
                   "codexExitCode": completed.returncode, "expected": expected,
                   "observed": response, "pluginDisabledForInvocation": True,
                   "priorDisabledPathsRetained": True, "events": str(args.draft / "discovery-events.jsonl"),
                   "temporaryFixture": str(fixture), "temporaryCleanup": "pending"}
    receipt["temporaryCleanup"] = "verified" if not fixture.exists() else "failed"
    receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": receipt["status"], "receipt": str(receipt_path),
                      "temporaryCleanup": receipt["temporaryCleanup"]}))
    return 0 if passed and not fixture.exists() else 1


if __name__ == "__main__":
    sys.exit(main())
