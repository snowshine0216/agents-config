#!/usr/bin/env python3
"""Run one explicitly approved bounded trial after isolation proof (Python 3.11+)."""

import argparse
import json
import hashlib
from pathlib import Path

from model_routing.trial_cases import CASES
from model_routing.trial_isolation import source_fingerprint
from model_routing.trial_runner import run_case


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=CASES)
    parser.add_argument("model", choices=["gpt-6-luna", "gpt-6.1-sol"])
    parser.add_argument("--trial-root", type=Path, required=True)
    args = parser.parse_args()
    root = args.trial_root.resolve()
    proof = json.loads((root / "isolation-proof.json").read_text())
    if proof.get("outside_write") != "denied":
        raise ValueError("verified outer isolation required")
    if hashlib.sha256((root / "outer-sandbox.sb").read_bytes()).hexdigest() != proof.get("profile_sha256"):
        raise ValueError("outer sandbox differs from verified isolation proof")
    before = json.loads((root / "shared-before.json").read_text())
    paths = [Path(p) for p in before.get("roots", before["files"])]
    if source_fingerprint(paths)["files"] != before["files"]:
        raise ValueError("shared source drift before trial")
    result = run_case(root, root / "codex-home", ROOT, args.case, args.model)
    after = source_fingerprint(paths)
    result["shared_bound_unchanged"] = after["files"] == before["files"]
    if not result["shared_bound_unchanged"]:
        result["status"] = "source-drift"
    suffix = "-luna" if args.model == "gpt-6-luna" else "-sol"
    (root / (args.case + suffix) / "receipt.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({k: result[k] for k in ["case", "implementation_model", "status", "estimated_standard_credits", "elapsed_seconds", "shared_bound_unchanged"]}))
    return int(result["status"] != "passed")


if __name__ == "__main__":
    raise SystemExit(main())
