#!/usr/bin/env python3
"""Rehearse complete legacy recovery without writing to the source installation."""

import argparse
import hashlib
import importlib.util
import json
import os
import posixpath
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import sys
import tarfile
import tempfile
import zlib
from urllib.parse import unquote


SNAPSHOT_HELPER = Path(__file__).with_name("snapshot_archive.py")
MARKDOWN_LINK = re.compile(r"(?<!!)\[[^]]*\]\(([^)]+)\)")
MARKDOWN_REFERENCE = re.compile(r"(?m)^\s*\[[^]]+\]:\s*(\S+)")


class RestoreError(ValueError):
    pass


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def safe_relative(value):
    path = PurePosixPath(value)
    if (not value or "\\" in value or "\x00" in value or path.is_absolute()
            or any(part in ("", ".", "..") for part in value.split("/"))):
        raise RestoreError("unsafe manifest path")
    return path


def absolute_namespace(value):
    if not isinstance(value, str) or not value.startswith("/"):
        raise RestoreError("invalid absolute namespace")
    relative = safe_relative(value[1:])
    return PurePosixPath("/") / relative


def checked_copy(source, target, entry):
    target.parent.mkdir(parents=True, exist_ok=True)
    info = source.lstat()
    if entry["type"] == "file":
        if not stat.S_ISREG(info.st_mode) or sha256(source) != entry["sha256"]:
            raise RestoreError("source file mismatch")
        shutil.copyfile(source, target, follow_symlinks=False)
        target.chmod(entry["mode"])
    elif entry["type"] == "symlink":
        if not stat.S_ISLNK(info.st_mode) or os.readlink(source) != entry["target"]:
            raise RestoreError("source symlink mismatch")
        link = entry["target"]
        relative = PurePosixPath(entry["path"])
        resolved = posixpath.normpath(posixpath.join(str(relative.parent), link))
        if os.path.isabs(link) or resolved == ".." or resolved.startswith("../"):
            raise RestoreError("unsafe symlink target")
        target.symlink_to(entry["target"])
    else:
        raise RestoreError("invalid entry type")
    verify_entry(target, entry)


def verify_entry(path, entry):
    info = path.lstat()
    if entry["type"] == "file":
        valid = stat.S_ISREG(info.st_mode) and stat.S_IMODE(info.st_mode) == entry["mode"]
        valid = valid and sha256(path) == entry["sha256"]
    else:
        valid = stat.S_ISLNK(info.st_mode) and os.readlink(path) == entry["target"]
        valid = valid and stat.S_IMODE(info.st_mode) == entry["mode"]
    if not valid:
        raise RestoreError("restored entry mismatch")


def inventory_names(root):
    return {str(path.relative_to(root)) for path in root.rglob("*")
            if not stat.S_ISDIR(path.lstat().st_mode)}


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def load_snapshot_module():
    spec = importlib.util.spec_from_file_location("snapshot_archive", SNAPSHOT_HELPER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def restore_original(archive, destination):
    module = load_snapshot_module()
    snapshot = archive / "pre-sync"
    directory, indexed, tar_path, digest = module._load_snapshot(snapshot)
    seen = set()
    destination.mkdir(parents=True)
    with tarfile.open(tar_path, mode="r:gz") as stream:
        for member in stream:
            module._restore_member(stream, member, indexed, destination, seen)
    expected = {name for name, entry in indexed.items() if entry["type"] != "deleted"}
    if seen != expected:
        raise RestoreError("snapshot inventory mismatch")
    module._verify_restored_entries(destination, indexed)
    actual = inventory_names(destination)
    if actual != expected:
        raise RestoreError("restored inventory mismatch")
    return indexed, digest


def copy_inventory(source, destination, entries):
    names = set()
    for entry in entries:
        relative = safe_relative(entry["path"])
        name = str(relative)
        if name in names:
            raise RestoreError("duplicate inventory path")
        names.add(name)
        checked_copy(source / name, destination / name, entry)
    actual = inventory_names(destination)
    if actual != names:
        raise RestoreError("inventory contains extra or missing entries")
    source_names = inventory_names(source)
    if source_names != names:
        raise RestoreError("source inventory contains extra or missing entries")
    return names


def restore_legacy(archive, destination, manifest):
    packages = manifest["packages"]
    names = [package["name"] for package in packages]
    if len(names) != 31 or len(names) != len(set(names)):
        raise RestoreError("legacy package count or identity mismatch")
    source_root = absolute_namespace(manifest["sourceCheckout"])
    snapshot_root = load_json(archive / "pre-sync" / "manifest.json")["root"]
    if str(source_root) != snapshot_root or source_root.name != ".agents":
        raise RestoreError("legacy source namespace mismatch")
    templates_archive = absolute_namespace(manifest["templatesArchive"])
    recorded_archive = templates_archive.parent.parent
    if templates_archive != recorded_archive / "legacy" / "templates":
        raise RestoreError("template namespace mismatch")
    for package in packages:
        name = str(safe_relative(package["name"]))
        if "/" in name or not any(e["path"] == "SKILL.md" for e in package["files"]):
            raise RestoreError("invalid package metadata")
        source = archive / "legacy" / "skills" / name
        if (package["archive"] != str(recorded_archive / "legacy" / "skills" / name)
                or package["source"] != str(source_root / "skills" / name)):
            raise RestoreError("legacy package namespace mismatch")
        target = destination / "skills" / name
        copy_inventory(source, target, package["files"])
        metadata = (target / "SKILL.md").read_text(encoding="utf-8")
        if not re.search(r"(?m)^name:\s*['\"]?" + re.escape(name) + r"['\"]?\s*$", metadata):
            raise RestoreError("SKILL.md name mismatch")
    if manifest["runtimeManifest"] != str(recorded_archive / "runtime-before" / "manifest.json"):
        raise RestoreError("runtime namespace mismatch")
    templates = copy_inventory(archive / "legacy" / "templates", destination / "templates", manifest["templateFiles"])
    return names, templates


def restore_runtime(archive, destination):
    entries = load_json(archive / "runtime-before" / "manifest.json")
    if len(entries) != 8 or len({item["path"] for item in entries}) != 8:
        raise RestoreError("runtime inventory count mismatch")
    backups = []
    for entry in entries:
        if not Path(entry["path"]).is_absolute():
            raise RestoreError("runtime destination namespace mismatch")
        backup = str(safe_relative(entry["backup"]))
        backups.append(backup)
        checked_copy(archive / "runtime-before" / backup, destination / backup,
                     {"type": "file", "sha256": entry["sha256"], "mode": entry["mode"]})
    if len(set(backups)) != len(backups):
        raise RestoreError("duplicate runtime backup")
    return entries


def local_links(root):
    missing = []
    checked = 0
    for document in root.rglob("*.md"):
        if document.is_symlink():
            continue
        content = document.read_text(encoding="utf-8")
        for raw in MARKDOWN_LINK.findall(content) + MARKDOWN_REFERENCE.findall(content):
            target = unquote(raw.split("#", 1)[0].split("?", 1)[0].strip("<>"))
            if not target or ":" in target or target.startswith("/"):
                continue
            checked += 1
            if not (document.parent / target).exists():
                missing.append(f"{document.relative_to(root)} -> {target}")
    return {"checked": checked, "missing": sorted(set(missing))}


def steering_pointers(runtime_root, original, reconciled, source_checkout):
    pattern = re.compile(r"(?:" + re.escape(source_checkout)
                         + r"|~/\.agents)/([A-Za-z0-9_./-]+)")
    pointers = set()
    for backup in ("01-AGENTS.md", "03-AGENTS.md", "04-CLAUDE.md", "05-PLAYBOOK.md"):
        for match in pattern.findall((runtime_root / backup).read_text(encoding="utf-8")):
            pointers.add(match.rstrip(".,"))
    return {
        "count": len(pointers),
        "exactOriginalMissing": sorted(path for path in pointers if not (original / path).exists()),
        "reconciledMissing": sorted(path for path in pointers if not (reconciled / path).exists()),
    }


def verify(archive):
    archive = Path(archive).resolve()
    manifest = load_json(archive / "legacy" / "manifest.json")
    with tempfile.TemporaryDirectory(prefix="legacy-restore-") as temporary:
        root = Path(temporary)
        original = root / "exact-original" / ".agents"
        original_entries, digest = restore_original(archive, original)
        reconciled = root / "reconciled" / ".agents"
        shutil.copytree(original, reconciled, symlinks=True)
        names, templates = restore_legacy(archive, reconciled, manifest)
        runtime_root = root / "runtime-before"
        runtime = restore_runtime(archive, runtime_root)
        original_links = local_links(original)
        reconciled_links = local_links(reconciled)
        pointers = steering_pointers(runtime_root, original, reconciled, manifest["sourceCheckout"])
        receipt = {
            "schema": 1, "status": "verified", "archive": str(archive),
            "defaultRecoveryProfile": "exactOriginal",
            "profiles": {
                "exactOriginal": {"status": "verified", "contents": "pre-sync snapshot plus runtime-before"},
                "reconciledLegacyBaseline": {
                    "status": "archival-comparison-with-known-reference-gap",
                    "contents": "pre-sync snapshot with 31 legacy packages and 3 templates overlaid",
                },
            },
            "snapshot": {"archiveSha256": digest, "counts": {
                kind: sum(entry["type"] == kind for entry in original_entries.values())
                for kind in ("file", "symlink", "deleted")}},
            "legacy": {"packageCount": len(names), "packageNames": names,
                       "fileCount": sum(len(item["files"]) for item in manifest["packages"]),
                       "metadataNameCount": len(names),
                       "openaiMetadataCount": sum(any(item["path"] == "agents/openai.yaml"
                                                      for item in package["files"])
                                                  for package in manifest["packages"]),
                       "templateCount": len(templates)},
            "runtime": {"fileCount": len(runtime), "paths": [entry["path"] for entry in runtime]},
            "references": {"exactOriginal": original_links, "reconciled": reconciled_links,
                           "introducedByReconciliation": sorted(set(reconciled_links["missing"])
                                                          - set(original_links["missing"])),
                           "runtimeSteeringPointers": pointers},
            "knownHistoricalHealth": {"passed": 115, "failed": 5},
        }
    receipt["temporaryCleanup"] = "verified" if not root.exists() else "failed"
    if receipt["temporaryCleanup"] != "verified":
        receipt["status"] = "failed"
    return receipt


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive")
    parser.add_argument("--receipt", type=Path)
    args = parser.parse_args()
    try:
        receipt = verify(args.archive)
    except (EOFError, zlib.error, tarfile.TarError):
        receipt = {"schema": 1, "status": "failed", "issue": "ARCHIVE_DECODE_FAILED"}
    except OSError:
        receipt = {"schema": 1, "status": "failed", "issue": "ARCHIVE_IO_FAILED"}
    except (RestoreError, ValueError, KeyError, TypeError, UnicodeError):
        receipt = {"schema": 1, "status": "failed", "issue": "RESTORE_VALIDATION_FAILED"}
    except Exception:
        receipt = {"schema": 1, "status": "failed", "issue": "RESTORE_UNEXPECTED_FAILURE"}
    serialized = json.dumps(receipt, indent=2, sort_keys=True)
    if args.receipt:
        try:
            args.receipt.parent.mkdir(parents=True, exist_ok=True)
            args.receipt.write_text(serialized + "\n", encoding="utf-8")
        except OSError:
            receipt = {"schema": 1, "status": "failed", "issue": "RECEIPT_WRITE_FAILED"}
            serialized = json.dumps(receipt, indent=2, sort_keys=True)
    print(serialized)
    return 0 if receipt["status"] == "verified" else 1


if __name__ == "__main__":
    sys.exit(main())
