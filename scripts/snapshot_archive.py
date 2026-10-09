"""Verification and safe restoration for preservation snapshot archives."""

import hashlib
import json
import os
import pathlib
import posixpath
import stat
import tarfile
import tempfile
import zlib


class SnapshotError(ValueError):
    """Raised when a snapshot cannot be safely verified."""

    def __init__(self, message, archive_digest=None):
        super().__init__(message)
        self.archive_digest = archive_digest


def _safe_relative_path(value):
    if not isinstance(value, str) or not value or "\\" in value or "\x00" in value:
        raise SnapshotError("unsafe path")
    parts = value.split("/")
    if value.startswith("/") or any(part in ("", ".", "..") for part in parts):
        raise SnapshotError("unsafe path")
    return pathlib.PurePosixPath(value)


def _validate_target(path, target):
    if not isinstance(target, str) or not target or "\x00" in target or target.startswith("/") or "\\" in target:
        raise SnapshotError("unsafe symlink target")
    resolved = posixpath.normpath(posixpath.join(str(path.parent), target))
    if resolved == ".." or resolved.startswith("../"):
        raise SnapshotError("unsafe symlink target")


def _validate_manifest(manifest):
    if not isinstance(manifest, dict) or type(manifest.get("schema")) is not int or manifest["schema"] != 1:
        raise SnapshotError("invalid manifest schema")
    for field in ("root", "head", "cachedOriginMain"):
        if not isinstance(manifest.get(field), str):
            raise SnapshotError("invalid manifest metadata")
    for field in ("head", "cachedOriginMain"):
        value = manifest[field]
        if len(value) not in (40, 64) or any(char not in "0123456789abcdef" for char in value):
            raise SnapshotError("invalid manifest identity")
    _validate_metadata_map(manifest.get("metadataSha256"))
    digest = manifest.get("archiveSha256")
    if not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
        raise SnapshotError("invalid archive digest")
    entries = manifest.get("entries")
    if not isinstance(entries, list):
        raise SnapshotError("invalid manifest entries")
    indexed = {}
    for entry in entries:
        kind = entry.get("type") if isinstance(entry, dict) else None
        required = {"file": {"type", "path", "sha256", "mode"}, "symlink": {"type", "path", "target", "mode"}, "deleted": {"type", "path"}}
        if not isinstance(kind, str) or kind not in required or set(entry) != required[kind]:
            raise SnapshotError("invalid manifest entry")
        path = _safe_relative_path(entry["path"])
        key = str(path)
        if key in indexed:
            raise SnapshotError("duplicate manifest path")
        if kind in ("file", "symlink"):
            mode = entry["mode"]
            if type(mode) is not int or mode < 0 or mode > 0o7777:
                raise SnapshotError("invalid mode")
        if kind == "file":
            expected = entry["sha256"]
            if not isinstance(expected, str) or len(expected) != 64 or any(c not in "0123456789abcdef" for c in expected):
                raise SnapshotError("invalid file digest")
        if kind == "symlink":
            _validate_target(path, entry["target"])
        indexed[key] = entry
    return indexed


def _validate_metadata_map(metadata):
    required = {"refs.txt", "worktrees.txt", "status.txt", "tracked.patch"}
    optional = {"initial-verification.json"}
    if not isinstance(metadata, dict) or not required.issubset(metadata):
        raise SnapshotError("invalid metadata inventory")
    if set(metadata) - required - optional:
        raise SnapshotError("invalid metadata inventory")
    for digest in metadata.values():
        if not isinstance(digest, str) or len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest):
            raise SnapshotError("invalid metadata digest")


def _hash_stream(stream, destination=None):
    digest = hashlib.sha256()
    while block := stream.read(1024 * 1024):
        digest.update(block)
        if destination is not None:
            destination.write(block)
    return digest.hexdigest()


def _hash_file(path):
    with path.open("rb") as stream:
        return _hash_stream(stream)


def _load_snapshot(snapshot):
    directory = pathlib.Path(snapshot)
    try:
        manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
        archive_path = directory / "files.tar.gz"
        archive_digest = _hash_file(archive_path)
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise SnapshotError("cannot read snapshot") from error
    indexed = _validate_manifest(manifest)
    _verify_metadata(directory, manifest)
    if archive_digest != manifest["archiveSha256"]:
        raise SnapshotError("archive digest mismatch", archive_digest)
    return directory, indexed, archive_path, archive_digest


def _verify_metadata(directory, manifest):
    inventory = manifest["metadataSha256"]
    _validate_metadata_map(inventory)
    expected_names = {"refs.txt", "worktrees.txt", "status.txt", "tracked.patch"}
    if _is_present(directory / "initial-verification.json"):
        expected_names.add("initial-verification.json")
    if set(inventory) != expected_names:
        raise SnapshotError("invalid metadata inventory")
    for name, expected_digest in inventory.items():
        metadata_path = directory / name
        try:
            if not stat.S_ISREG(metadata_path.lstat().st_mode):
                raise SnapshotError("invalid metadata file")
            actual_digest = _hash_file(metadata_path)
        except SnapshotError:
            raise
        except OSError as error:
            raise SnapshotError("metadata file missing") from error
        if actual_digest != expected_digest:
            raise SnapshotError("metadata digest mismatch")
    refs = _parse_refs(directory / "refs.txt")
    worktrees = _parse_worktrees(directory / "worktrees.txt")
    if refs.get("refs/remotes/origin/main") != manifest["cachedOriginMain"]:
        raise SnapshotError("cached origin identity mismatch")
    matching = [record for record in worktrees if record["worktree"] == manifest["root"]]
    if len(matching) != 1:
        raise SnapshotError("head identity mismatch")
    checkout = matching[0]
    if checkout["HEAD"] != manifest["head"]:
        raise SnapshotError("head identity mismatch")
    branch = checkout.get("branch")
    if not isinstance(branch, str) or refs.get(branch) != manifest["head"]:
        raise SnapshotError("head identity mismatch")


def _is_present(path):
    try:
        path.lstat()
        return True
    except FileNotFoundError:
        return False


def _valid_refname(value):
    parts = value.split("/")
    return (
        value.startswith("refs/")
        and all(parts)
        and ".." not in value
        and "\\" not in value
        and not any(char in value for char in " ~^:?*[\x00")
    )


def _parse_refs(path):
    try:
        lines = path.read_text(encoding="ascii").splitlines()
    except (OSError, UnicodeError) as error:
        raise SnapshotError("invalid refs inventory") from error
    refs = {}
    for line in lines:
        fields = line.split(" ")
        if len(fields) != 2 or line != f"{fields[0]} {fields[1]}":
            raise SnapshotError("invalid refs inventory")
        object_id, refname = fields
        if not _valid_object_id(object_id) or not _valid_refname(refname) or refname in refs:
            raise SnapshotError("invalid refs inventory")
        refs[refname] = object_id
    return refs


def _valid_object_id(value):
    return len(value) in (40, 64) and all(char in "0123456789abcdef" for char in value)


def _parse_worktrees(path):
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as error:
        raise SnapshotError("invalid worktree inventory") from error
    records = []
    current = {}
    for line in lines + [""]:
        if not line:
            _append_worktree_record(records, current)
            current = {}
            continue
        key, separator, value = line.partition(" ")
        if key == "detached" and not separator and key not in current:
            current[key] = True
            continue
        if not separator or not value or key not in {"worktree", "HEAD", "branch"} or key in current:
            raise SnapshotError("invalid worktree inventory")
        current[key] = value
    if len({record["worktree"] for record in records}) != len(records):
        raise SnapshotError("invalid worktree inventory")
    return records


def _append_worktree_record(records, current):
    if not current:
        return
    required = {"worktree", "HEAD"}
    has_branch = "branch" in current
    has_detached = current.get("detached") is True
    if set(current) - {"worktree", "HEAD", "branch", "detached"}:
        raise SnapshotError("invalid worktree inventory")
    if set(current) & required != required or has_branch == has_detached:
        raise SnapshotError("invalid worktree inventory")
    if not _valid_object_id(current["HEAD"]):
        raise SnapshotError("invalid worktree inventory")
    if has_branch and (not _valid_refname(current["branch"]) or not current["branch"].startswith("refs/heads/")):
        raise SnapshotError("invalid worktree inventory")
    records.append(dict(current))


def _restore_archive_and_check(archive_path, expected):
    seen = set()
    try:
        archive = tarfile.open(archive_path, mode="r:gz")
        with tempfile.TemporaryDirectory(prefix="snapshot-restore-") as temporary:
            root = pathlib.Path(temporary)
            with archive:
                for member in archive:
                    _restore_member(archive, member, expected, root, seen)
            expected_names = {name for name, entry in expected.items() if entry["type"] != "deleted"}
            if seen != expected_names:
                raise SnapshotError("archive member set mismatch")
            _verify_restored_entries(root, expected)
    except SnapshotError:
        raise
    except (OSError, tarfile.TarError, EOFError, zlib.error, ValueError) as error:
        raise SnapshotError("archive decoding error") from error


def _restore_member(archive, member, expected, root, seen):
    relative = _safe_relative_path(member.name)
    name = str(relative)
    if name in seen:
        raise SnapshotError("duplicate archive member")
    entry = expected.get(name)
    if entry is None or entry["type"] == "deleted":
        raise SnapshotError("unexpected archive member")
    mode = member.mode & 0o7777
    _ensure_parent(root, relative)
    destination = root.joinpath(*relative.parts)
    if member.isfile() and entry["type"] == "file":
        _restore_file_member(archive, member, entry, destination, mode)
    elif member.issym() and entry["type"] == "symlink":
        _restore_symlink_member(member, entry, destination, relative, mode)
    else:
        raise SnapshotError("archive member type mismatch")
    seen.add(name)


def _restore_file_member(archive, member, entry, destination, mode):
    if mode != entry["mode"]:
        raise SnapshotError("file member mismatch")
    source = archive.extractfile(member)
    if source is None:
        raise SnapshotError("archive decoding error")
    with source, destination.open("xb") as output:
        actual_digest = _hash_stream(source, output)
    if actual_digest != entry["sha256"]:
        raise SnapshotError("file member mismatch")
    destination.chmod(mode)


def _restore_symlink_member(member, entry, destination, relative, mode):
    _validate_target(relative, member.linkname)
    if member.linkname != entry["target"] or mode != entry["mode"]:
        raise SnapshotError("symlink member mismatch")
    os.symlink(member.linkname, destination)


def _ensure_parent(root, relative_path):
    current = root
    for part in relative_path.parts[:-1]:
        current = current / part
        try:
            info = current.lstat()
        except FileNotFoundError:
            current.mkdir()
            continue
        if not stat.S_ISDIR(info.st_mode):
            raise SnapshotError("unsafe symlink parent")


def _verify_restored_entries(root, entries):
    for name, entry in entries.items():
        path = root.joinpath(*pathlib.PurePosixPath(name).parts)
        if entry["type"] == "deleted":
            if path.exists() or path.is_symlink():
                raise SnapshotError("deleted path restored")
        elif entry["type"] == "symlink":
            _verify_restored_symlink(path, entry)
        else:
            _verify_restored_file(path, entry)


def _verify_restored_symlink(path, entry):
    info = path.lstat()
    if not stat.S_ISLNK(info.st_mode) or os.readlink(path) != entry["target"]:
        raise SnapshotError("restored symlink mismatch")
    if stat.S_IMODE(info.st_mode) != entry["mode"]:
        raise SnapshotError("symlink mode not preserved")


def _verify_restored_file(path, entry):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or stat.S_IMODE(info.st_mode) != entry["mode"]:
        raise SnapshotError("restored file mode mismatch")
    try:
        actual_digest = _hash_file(path)
    except OSError as error:
        raise SnapshotError("restored file unreadable") from error
    if actual_digest != entry["sha256"]:
        raise SnapshotError("restored file content mismatch")


def verify_snapshot(snapshot):
    """Return a content-free verification receipt for one snapshot directory."""
    counts = {"file": 0, "symlink": 0, "deleted": 0}
    issues = []
    try:
        _, entries, archive_path, archive_digest = _load_snapshot(snapshot)
        counts = {kind: sum(item["type"] == kind for item in entries.values()) for kind in counts}
        _restore_archive_and_check(archive_path, entries)
        status = "verified"
    except SnapshotError as error:
        issues.append(str(error))
        archive_digest = error.archive_digest
        status = "failed"
    except (OSError, tarfile.TarError, EOFError, zlib.error, ValueError):
        issues.append("snapshot I/O or archive decoding error")
        archive_digest = None
        status = "failed"
    return {
        "schema": 1,
        "status": status,
        "snapshot": str(snapshot),
        "archiveSha256": archive_digest,
        "counts": counts,
        "issues": issues,
    }
