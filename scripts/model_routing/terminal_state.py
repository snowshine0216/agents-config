"""Classify current native failures while retaining historical error metadata."""


def failure_metadata(event):
    if event is None:
        return None
    payload = event["payload"]
    return {"event_type": payload["type"], "turn_id": payload.get("turn_id"),
            "timestamp": event.get("timestamp")}


def proven_resumption(failure, contexts, events, parse_time):
    if not contexts:
        return False
    latest = contexts[-1]
    old_turn = failure["payload"].get("turn_id")
    new_turn = latest["payload"].get("turn_id")
    if not old_turn or not new_turn or old_turn == new_turn:
        return False
    if not failure.get("timestamp") or not latest.get("timestamp"):
        return False
    old_position = next(index for index, event in enumerate(events) if event is failure)
    new_position = next(index for index, event in enumerate(events) if event is latest)
    prior = [event for event in events[:old_position] if event.get("type") == "turn_context"]
    if any(event["payload"].get("turn_id") == new_turn for event in prior):
        return False
    starts = [event for event in prior if event["payload"].get("turn_id") == old_turn and event.get("timestamp")]
    if not starts:
        return False
    failed_at = parse_time(failure["timestamp"])
    return (old_position < new_position and parse_time(starts[-1]["timestamp"]) <= failed_at
            and failed_at < parse_time(latest["timestamp"]))


def failure_state(events, contexts, parse_time):
    terminals = [event for event in events if event.get("type") == "event_msg"
                 and event.get("payload", {}).get("type") in {"turn_aborted", "task_complete"}]
    failed = [event for event in terminals if event["payload"]["type"] == "turn_aborted"
              or event["payload"].get("error")]
    current = failed[-1] if failed and failed[-1] is terminals[-1] else None
    if current is not None and proven_resumption(current, contexts, events, parse_time):
        current = None
    return current, [failure_metadata(event) for event in failed]
