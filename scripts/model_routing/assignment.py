"""Read an existing owned adoption as a coordinator's assigned-run boundary."""

from datetime import datetime
import hashlib

from matt_ownership import Issue, identity, load_record, matching_run, record_path


def coordinator_assignment(pointer):
    checkout, common = identity(pointer["checkout"])
    run_id, owner = pointer["run_id"], pointer["owner"]
    try:
        record = matching_run(load_record(common, run_id), checkout, common, owner, run_id)
    except Issue as error:
        raise ValueError(error.code) from error
    adoption = record.get("adoption", {})
    if record.get("state") != "active" or record.get("mode") != "adopted-coordinator" or not adoption.get("approval_ref"):
        raise ValueError("coordinator boundary requires an active approved existing-checkout adoption")
    created = datetime.fromisoformat(adoption["created_at"].replace("Z", "+00:00"))
    if created.tzinfo is None:
        raise ValueError("owned adoption boundary must include timezone")
    path = record_path(common, run_id)
    return {"since": created.timestamp(), "checkout": str(checkout), "run_id": run_id,
            "owner": owner, "created_at": adoption["created_at"],
            "source": {"kind": "matt-owned-adoption", "path": str(path),
                       "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}}
