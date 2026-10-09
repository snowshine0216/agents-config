#!/usr/bin/env python3
"""Verify and safely round-trip a preservation snapshot."""

import json
import sys

from snapshot_archive import verify_snapshot


def main(arguments):
    if len(arguments) != 1:
        print(json.dumps({"schema": 1, "status": "failed", "issues": ["expected snapshot directory"]}))
        return 2
    receipt = verify_snapshot(arguments[0])
    print(json.dumps(receipt, sort_keys=True))
    return 0 if receipt["status"] == "verified" else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
