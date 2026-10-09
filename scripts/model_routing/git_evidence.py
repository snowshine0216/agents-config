"""Read-only Git verification for candidates and returned worker commits."""

import subprocess

from .audit import SHA


def git(checkout, *args, input_data=None):
    return subprocess.run(["git", "-C", str(checkout), *args], input=input_data,
                          capture_output=True, check=False)


def exists(checkout, commit):
    return isinstance(commit, str) and bool(SHA.fullmatch(commit)) and git(checkout, "cat-file", "-e", commit + "^{commit}").returncode == 0


def patch_id(checkout, commit):
    # Compare edited bytes without including independently changed context.
    patch = git(checkout, "show", "--format=", "--no-ext-diff", "--no-textconv", "--binary",
                "--unified=0", "--inter-hunk-context=0", commit)
    if patch.returncode:
        return None
    identity = git(checkout, "patch-id", "--verbatim", input_data=patch.stdout)
    values = identity.stdout.split()
    return values[0] if not identity.returncode and values else None


def check_git_evidence(checkout, record):
    candidate, base = record.get("candidate"), record.get("review_base")
    head = git(checkout, "rev-parse", "HEAD")
    if head.returncode or head.stdout.decode().strip() != candidate:
        return ["CANDIDATE_HEAD_MISMATCH"]
    issues = []
    if not exists(checkout, base):
        issues.append("INVALID_REVIEW_BASE_OBJECT")
    elif git(checkout, "merge-base", base, candidate).stdout.decode().strip() != base:
        issues.append("REVIEW_BASE_NOT_MERGE_BASE")
    for task in record.get("tasks", []):
        if task.get("kind") != "implementation" or task.get("status") != "complete":
            continue
        label, original = task.get("id", "unnamed"), task.get("commit")
        integrated = task.get("integrated_commit", original)
        if not exists(checkout, original) or not exists(checkout, integrated):
            issues.append(f"{label}: MISSING_COMMIT_OBJECT")
            continue
        if git(checkout, "merge-base", "--is-ancestor", integrated, candidate).returncode:
            issues.append(f"{label}: WORKER_COMMIT_NOT_INTEGRATED")
        if integrated != original:
            before, after = patch_id(checkout, original), patch_id(checkout, integrated)
            if not task.get("integration_reason") or before is None or before != after:
                issues.append(f"{label}: UNVERIFIED_INTEGRATION_MAPPING")
    return issues
