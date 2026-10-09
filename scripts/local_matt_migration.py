#!/usr/bin/env python3
"""Preserve, retire and rehearse local runtime bindings without resetting project work.

Raw runtime configuration stays in a private offline archive. Restore is deliberately
fixture-only: select a reviewed subset for a live rollback after finishing active work.
Deployment requires Python 3.11+ (tomllib), or tomli installed for older Python.
"""

import argparse
import hashlib
import importlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import tarfile
import tempfile


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def present(path):
    return path.exists() or path.is_symlink()


def safe_path(value):
    if not isinstance(value, str) or not value or "\\" in value or "\x00" in value:
        raise ValueError("unsafe path")
    if value.startswith("/") or any(part in ("", ".", "..") for part in value.split("/")):
        raise ValueError("unsafe path")
    return PurePosixPath(value)


def walk(path):
    yield path
    if path.is_dir() and not path.is_symlink():
        for child in sorted(path.iterdir()):
            yield from walk(child)


def credential_path(path):
    for part in path.parts:
        name = part.lower()
        if (((name == ".env" or name.startswith(".env.")) and name != ".env.example")
                or Path(name).suffix in {".pem", ".key"}
                or name.startswith("credentials") or name == "auth.json"):
            return True
    return False


def describe(path, root):
    info = path.lstat()
    entry = {"path": path.relative_to(root).as_posix(), "mode": stat.S_IMODE(info.st_mode)}
    if stat.S_ISLNK(info.st_mode):
        return {**entry, "type": "symlink", "target": os.readlink(path)}
    if stat.S_ISDIR(info.st_mode):
        return {**entry, "type": "directory"}
    if stat.S_ISREG(info.st_mode):
        return {**entry, "type": "file", "sha256": digest(path)}
    raise ValueError("unsupported filesystem object")


def private_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")
    path.chmod(0o600)


def preserve(home, archive, resources):
    """Copy exact original bytes and link strings; never traverse symlink targets."""
    home, archive = Path(home), Path(archive)
    if present(archive):
        raise ValueError("archive already exists; preserve original evidence")
    archive.mkdir(parents=True, mode=0o700)
    archive.chmod(0o700)
    payload = archive / "payload"
    payload.mkdir(mode=0o700)
    entries, absent, excluded = [], [], []
    for resource in resources:
        source = home / safe_path(resource)
        if not present(source):
            absent.append(resource)
            continue
        for path in walk(source):
            if credential_path(path):
                excluded.append(path.relative_to(home).as_posix())
                continue
            entry = describe(path, home)
            target = payload / entry["path"]
            target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            if entry["type"] == "directory":
                target.mkdir(exist_ok=True, mode=0o700)
            elif entry["type"] == "symlink":
                target.symlink_to(entry["target"])
            else:
                shutil.copyfile(path, target)
                target.chmod(0o600)
            entries.append(entry)
    manifest = {"schema": 1, "kind": "local-runtime-original", "home": str(home),
                "entries": entries, "absent": absent, "resources": list(resources),
                "excludedCredentialPaths": excluded}
    private_json(archive / "local-manifest.json", manifest)
    mismatches = verify_tree(payload, manifest, private_payload=True)
    if mismatches:
        raise ValueError("preservation mismatch: " + ", ".join(mismatches))
    return manifest


def load_manifest(archive):
    manifest = json.loads((Path(archive) / "local-manifest.json").read_text())
    if manifest.get("schema") != 1 or manifest.get("kind") != "local-runtime-original":
        raise ValueError("invalid local manifest")
    seen = set()
    for entry in manifest["entries"]:
        safe_path(entry["path"])
        if entry["path"] in seen or entry["type"] not in {"file", "directory", "symlink"}:
            raise ValueError("invalid local entry")
        if type(entry["mode"]) is not int or not 0 <= entry["mode"] <= 0o7777:
            raise ValueError("invalid mode")
        seen.add(entry["path"])
    for value in manifest["absent"]:
        safe_path(value)
    return manifest


def ensure_safe_parent(root, path):
    current = root
    if current.is_symlink():
        raise ValueError("symlink parent")
    for part in path.relative_to(root).parts[:-1]:
        current /= part
        if current.is_symlink() or (present(current) and not current.is_dir()):
            raise ValueError("symlink parent or non-directory parent")


def verify_tree(root, manifest, private_payload=False):
    issues = []
    for entry in manifest["entries"]:
        path = Path(root) / safe_path(entry["path"])
        ensure_safe_parent(Path(root), path)
        if not present(path):
            issues.append(entry["path"] + ": missing")
            continue
        actual = describe(path, Path(root))
        if private_payload and actual["type"] in {"file", "directory"}:
            actual["mode"] = entry["mode"]
        if actual != entry:
            issues.append(entry["path"] + ": content/type/mode mismatch")
    for absent in manifest["absent"]:
        path = Path(root) / safe_path(absent)
        ensure_safe_parent(Path(root), path)
        if present(path):
            issues.append(absent + ": originally absent")
    return issues


def restore_fixture(archive, fixture):
    """Restore manifest-owned original paths, refusing any overwrite or unsafe parent."""
    archive, fixture = Path(archive), Path(fixture)
    manifest = load_manifest(archive)
    payload = archive / "payload"
    if verify_tree(payload, manifest, private_payload=True):
        raise ValueError("preservation mismatch; refusing restoration")
    for entry in manifest["entries"]:
        target = fixture / entry["path"]
        ensure_safe_parent(fixture, target)
        if present(target):
            raise ValueError("existing owned path; refusing overwrite")
    fixture.mkdir(parents=True, exist_ok=True)
    directories = []
    for entry in manifest["entries"]:
        target = fixture / entry["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        if entry["type"] == "directory":
            target.mkdir(exist_ok=True)
            directories.append((target, entry["mode"]))
        elif entry["type"] == "symlink":
            target.symlink_to(entry["target"])
            if hasattr(os, "lchmod"):
                os.lchmod(target, entry["mode"])
        else:
            shutil.copyfile(payload / entry["path"], target)
            target.chmod(entry["mode"])
    for directory, mode in reversed(directories):
        directory.chmod(mode)
    issues = verify_tree(fixture, manifest)
    if issues:
        raise ValueError("restored fixture mismatch: " + ", ".join(issues))
    return {"schema": 1, "status": "verified", "entries": len(manifest["entries"]),
            "manifestSha256": digest(archive / "local-manifest.json"), "issues": []}


def rehearsal(archive):
    with tempfile.TemporaryDirectory(prefix="local-runtime-restore-") as temporary:
        fixture = Path(temporary) / "home"
        fixture.mkdir()
        sentinel = fixture / "later-project-work"
        sentinel.write_text("retained")
        receipt = restore_fixture(archive, fixture)
        if sentinel.read_text() != "retained":
            raise ValueError("unrelated fixture path changed")
        return {**receipt, "unrelatedWorkPreserved": True, "fixtureRemoved": True}


def git(root, *arguments):
    return subprocess.check_output(["git", "-C", str(root), *arguments])


def snapshot_checkout(root, archive):
    """Create existing A1 schema; external links remain in the local manifest only."""
    root, directory = Path(root), Path(archive) / "pre-sync"
    directory.mkdir(mode=0o700)
    metadata = {"refs.txt": git(root, "show-ref"),
                "worktrees.txt": git(root, "worktree", "list", "--porcelain"),
                "status.txt": git(root, "status", "--porcelain=v1", "--ignored"),
                "tracked.patch": git(root, "diff", "HEAD", "--binary")}
    for name, data in metadata.items():
        (directory / name).write_bytes(data)
        (directory / name).chmod(0o600)
    entries, omitted = [], []
    with tarfile.open(directory / "files.tar.gz", "w:gz") as output:
        for path in walk(root):
            relative = path.relative_to(root).as_posix()
            if relative == "." or relative.startswith(".git/") or relative == ".git" or (path.is_dir() and not path.is_symlink()):
                continue
            if credential_path(path):
                omitted.append({"path": relative, "reason": "credential path excluded"})
                continue
            entry = describe(path, root)
            if entry["type"] == "symlink":
                target = entry["target"]
                normalized = os.path.normpath(str(Path(relative).parent / target))
                if target.startswith("/") or normalized == ".." or normalized.startswith("../"):
                    omitted.append({"path": relative, "reason": "external link preserved in local manifest"})
                    continue
            entries.append(entry)
            output.add(path, arcname=relative, recursive=False)
    for relative in git(root, "ls-files", "-z").decode().split("\x00"):
        if relative and not present(root / relative):
            entries.append({"type": "deleted", "path": relative})
    manifest = {"schema": 1, "root": str(root), "head": git(root, "rev-parse", "HEAD").decode().strip(),
                "cachedOriginMain": git(root, "rev-parse", "origin/main").decode().strip(),
                "entries": entries, "archiveSha256": digest(directory / "files.tar.gz"),
                "metadataSha256": {name: digest(directory / name) for name in metadata}}
    private_json(directory / "manifest.json", manifest)
    private_json(directory / "omitted-external-bindings.json", omitted)
    (directory / "files.tar.gz").chmod(0o600)
    return {"entries": len(entries), "omitted": omitted}


def adapt_steering(text, home):
    workflow = f"""## Workflow
1. **Scope and route**
   - Restate the task in at most two lines. Read `{home}/.agents/docs/agents/skill-routing.md` for discovery, specs, tickets, implementation, bugs, reviews, and releases.
   - Matt is the sole active workflow: grill-with-docs for discovery; to-spec and to-tickets for substantive work; implement-spec for an approved backlog; implement for small known work.
2. **One acceptance boundary**
   - Agree scope, ticket dependencies, acceptance examples, and test boundaries together when unresolved. Reuse accepted scope and decisions across skills and turns; decide reversible in-scope details autonomously.
   - Ask only for unresolved material scope or contract changes, irreversible actions, missing authority or credentials, and protected release gates. The plan template is optional rationale, not another approval gate.
3. **Isolation and execution**
   - Work on a nonprotected branch. The coordinator delegates bounded implementation slices and retains integration authority. Explicit implement-spec invocation covers all linked tickets.
   - Give each worker one owned temporary checkout; serialize shared Git/ref changes and integration. Follow the routing document and worktree ownership helper; never share the coordinator's checkout writer token.
   - Accepted implementation authorizes local scoped commits. Use TDD where tests exist or the change warrants tests.
4. **Verification and handoff**
   - Execute relevant checks before claiming completion. Record RED/GREEN or other executed proof, integrated tests/typechecks, Standards and Spec review, acceptance-to-evidence mapping, and declared gaps.
   - Frontend flows retain real desktop/mobile Playwright evidence. For skill changes, execute validation or self-tests.
   - Inspect existing docs/handoffs when continuing work; refresh durable state with `~/.agents/templates/handoff-template.md` when needed.
5. **Explicit Ship**
   - Run local Ship only when the human explicitly invokes `$ship` or selects Ship. Ordinary commits and draft-only PR authority follow the accepted scope and routing policy.
   - Never auto-merge protected branches or infer release authority from implementation approval.
"""
    candidate, count = re.subn(r"^## Workflow\n.*?(?=^## Operating Rules|\Z)",
                               workflow, text, flags=re.S | re.M)
    if count != 1:
        raise ValueError("expected one Workflow section; refusing deployment")
    return candidate


def prepare_steering(home):
    """Read and adapt both required policies before writing either one."""
    candidates = []
    for relative in [".codex/AGENTS.md", ".claude/CLAUDE.md"]:
        path = home / relative
        if path.is_symlink() or not path.is_file():
            raise ValueError("unsupported steering layout: " + relative)
        candidates.append((path, adapt_steering(path.read_text(), home)))
    return candidates


def plugin_inventory(path):
    return [describe(item, path) for item in walk(path) if item != path]


def retire_bindings(home, archive, names):
    retired = []
    manifest = load_manifest(archive)
    owned = {item["path"] for item in manifest["entries"]}
    for root in [".agents/skills", ".codex/skills", ".claude/skills"]:
        for name in sorted(names):
            relative = f"{root}/{name}"
            path = home / relative
            if not present(path):
                continue
            if relative not in owned:
                raise ValueError("unpreserved binding; refusing retirement")
            # Unrelated foreign bindings remain owned by their current project.
            if path.is_symlink():
                resolved = path.resolve(strict=False)
                if not resolved.is_relative_to(home / ".agents/skills"):
                    raise ValueError("foreign binding; refusing retirement")
                path.unlink()
            elif path.is_dir():
                shutil.rmtree(path)
            else:
                raise ValueError("unexpected binding object")
            retired.append(relative)
    return retired


def preflight_live(home, archive, names):
    """Check every mutation boundary before any writes; concurrent edits stay intact."""
    manifest = load_manifest(archive)
    if Path(manifest["home"]).resolve() != home.resolve():
        raise ValueError("archive home mismatch")
    resources = [f"{root}/{name}" for root in [".agents/skills", ".codex/skills", ".claude/skills"]
                 for name in sorted(names)]
    resources += [".codex/AGENTS.md", ".claude/CLAUDE.md", ".codex/config.toml", ".claude/skills/ship"]
    resources += [".agents/.skill-lock.json", ".claude/skills/.agents-skill-lock.json", ".claude/skills/EXTERNAL-SKILLS.md"]
    for resource in resources:
        path = home / resource
        ensure_safe_parent(home, path)
        expected = [item for item in manifest["entries"] if item["path"] == resource
                    or item["path"].startswith(resource + "/")]
        if path.is_symlink() and not path.resolve(strict=False).is_relative_to(home / ".agents/skills"):
            raise ValueError("foreign binding; refusing deployment")
        actual = [describe(item, home) for item in walk(path)] if present(path) else []
        if actual != expected:
            raise ValueError("live resource changed since preservation: " + resource)
    for resource in [".agents/.skill-lock.json", ".claude/skills/.agents-skill-lock.json"]:
        path = home / resource
        if path.exists() and not isinstance(json.loads(path.read_text()).get("skills", {}), dict):
            raise ValueError("invalid skill lock metadata")


def parse_toml(text):
    """Load the parser only for deployment; preservation/restore need no extra package."""
    for name in ("tomllib", "tomli"):
        try:
            parser = importlib.import_module(name)
            break
        except ImportError:
            continue
    else:
        raise ValueError("TOML parser unavailable; use Python 3.11+ or install tomli before deployment")
    try:
        return parser.loads(text)
    except parser.TOMLDecodeError:
        raise ValueError("invalid TOML configuration; refusing deployment") from None


def disabled_skill_paths(text):
    """Read valid table arrays and inline arrays through the TOML parser."""
    skills = parse_toml(text).get("skills", {})
    if not isinstance(skills, dict) or not isinstance(skills.get("config", []), list):
        raise ValueError("invalid skills.config structure; refusing deployment")
    entries = skills.get("config", [])
    for entry in entries:
        if (not isinstance(entry, dict) or not isinstance(entry.get("path"), str)
                or type(entry.get("enabled", True)) is not bool):
            raise ValueError("invalid skills.config entry; refusing deployment")
    return {entry["path"] for entry in entries if entry.get("enabled") is False}


def prepare_codex_config(text, home, names):
    """Validate the entire candidate before any source bindings or policies change."""
    disabled = disabled_skill_paths(text)
    required = {str(home / ".agents/skills" / name / "SKILL.md") for name in names}
    candidate = text
    for path in sorted(required - disabled):
        candidate += f"\n[[skills.config]]\npath = {json.dumps(path)}\nenabled = false\n"
    try:
        prepared_disabled = disabled_skill_paths(candidate)
    except ValueError:
        raise ValueError("cannot safely extend skills.config; no runtime changes made") from None
    if not required.issubset(prepared_disabled):
        raise ValueError("candidate configuration does not disable every retired skill")
    return candidate


def reconcile_metadata(home, archive, names):
    """Retire package-manager pointers as well as filesystem discovery bindings."""
    manifest = load_manifest(archive)
    resources = [".agents/.skill-lock.json", ".claude/skills/.agents-skill-lock.json", ".claude/skills/EXTERNAL-SKILLS.md"]
    expected = {item["path"]: item for item in manifest["entries"]}
    for resource in resources:
        path = home / resource
        if present(path) and describe(path, home) != expected.get(resource):
            raise ValueError("live metadata changed since preservation")
    removed = {}
    for resource in resources[:2]:
        path = home / resource
        if not path.exists():
            continue
        metadata = json.loads(path.read_text())
        removed[resource] = sorted(set(metadata.get("skills", {})) & names)
        metadata["skills"] = {key: value for key, value in metadata.get("skills", {}).items() if key not in names}
        path.write_text(json.dumps(metadata, indent=2) + "\n")
    pointer = home / resources[2]
    if pointer.exists():
        pointer.write_text("# External skills\n\nMatt workflow skills are provided by the native `mattpocock-skills@mattpocock` plugin.\n"
                           f"Read `{home}/.agents/docs/agents/skill-routing.md` for execution authority.\n"
                           f"Original local bindings and package metadata are privately preserved in `{archive}`.\n"
                           "Foreign skill bindings remain under their existing owners.\n")
    return removed


def prepare_ship(home):
    """Validate the existing layout and build the wrapper before retiring skills."""
    canonical = home / ".agents/skills/ship"
    metadata = canonical / "agents/openai.yaml"
    if "allow_implicit_invocation: false" not in metadata.read_text():
        raise ValueError("Ship explicit-only metadata missing")
    wrapper = home / ".claude/skills/ship"
    if wrapper.parent.is_symlink() or not wrapper.parent.is_dir():
        raise ValueError("Ship wrapper parent must exist as a directory")
    if present(wrapper) and (wrapper.is_symlink() or not wrapper.is_dir()):
        raise ValueError("Ship wrapper must be a directory")
    return wrapper, f"""---
name: ship
description: Run the canonical Ship release workflow only after the human explicitly invokes Ship.
disable-model-invocation: true
---

# Ship

Read `{canonical}/SKILL.md` and follow that canonical workflow.
Resolve all relative resources from `{canonical}`. Discovery does not grant release authority.
"""


def bind_ship(wrapper, text):
    if present(wrapper):
        shutil.rmtree(wrapper)
    wrapper.mkdir()
    (wrapper / "SKILL.md").write_text(text)


def deploy(home, archive, inventory_path):
    home, archive = Path(home), Path(archive)
    manifest = load_manifest(archive)
    if verify_tree(archive / "payload", manifest, private_payload=True):
        raise ValueError("preservation mismatch; refusing deployment")
    inventory = json.loads(Path(inventory_path).read_text())
    names = set(inventory["retiredPackages"])
    preflight_live(home, archive, names)
    codex_plugin = home / ".codex/plugins/cache/mattpocock/mattpocock-skills/1.3.1"
    pristine = plugin_inventory(codex_plugin)
    steering = prepare_steering(home)
    ship_wrapper = prepare_ship(home)
    config = home / ".codex/config.toml"
    candidate = prepare_codex_config(config.read_text(), home, names)
    retired = retire_bindings(home, archive, names)
    for path, policy in steering:
        path.write_text(policy)
    bind_ship(*ship_wrapper)
    reconciled = reconcile_metadata(home, archive, names)
    config.write_text(candidate)
    if plugin_inventory(codex_plugin) != pristine:
        raise ValueError("native Codex plugin changed")
    return {"retiredBindings": retired, "retiredLockEntries": reconciled, "codexPluginPristine": True,
            "codexPluginManifestSha256": hashlib.sha256(json.dumps(pristine, sort_keys=True).encode()).hexdigest(),
            "restoration": rehearsal(archive)}


def runtime_resources():
    return [".agents/skills", ".agents/templates", ".agents/.skill-lock.json", ".agents/AGENTS.md",
            ".codex/skills", ".codex/AGENTS.md", ".codex/config.toml",
            ".claude/skills", ".claude/templates", ".claude/CLAUDE.md", ".claude/settings.json",
            ".claude/plugins/installed_plugins.json", ".claude/plugins/known_marketplaces.json", ".claude.json"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["preserve", "verify", "deploy"])
    parser.add_argument("--home", type=Path, default=Path.home())
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--inventory", type=Path)
    args = parser.parse_args()
    if args.action == "preserve":
        manifest = preserve(args.home, args.archive, runtime_resources())
        snapshot = snapshot_checkout(args.home / ".agents", args.archive)
        receipt = {"status": "preserved", "entries": len(manifest["entries"]), "snapshot": snapshot}
    elif args.action == "verify":
        receipt = rehearsal(args.archive)
    else:
        if not args.inventory:
            parser.error("deploy requires --inventory")
        receipt = deploy(args.home, args.archive, args.inventory)
    print(json.dumps(receipt, sort_keys=True))


if __name__ == "__main__":
    main()
