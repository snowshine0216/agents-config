"""Measured per-response usage and explicitly estimated Standard credit cost."""

import hashlib
import json
from pathlib import Path

from .runtime import own_history


RATES = {"gpt-6.1-sol": (50, 2.5, 250), "gpt-6-luna": (2.5, 0.25, 12.5)}
FIELDS = ("input_tokens", "cached_input_tokens", "output_tokens", "reasoning_output_tokens")


def credit_estimate(model, usage):
    uncached, cached, output = RATES[model]
    return ((usage["input_tokens"] - usage["cached_input_tokens"]) * uncached
            + usage["cached_input_tokens"] * cached + usage["output_tokens"] * output) / 1_000_000


def summarize_rollout(path, thread_id):
    data = Path(path).read_bytes()
    events = [json.loads(line) for line in data.splitlines() if line.strip()]
    _, own, _ = own_history(events, thread_id)
    contexts, responses, totals = {}, {}, {}
    for event in own:
        payload = event.get("payload", {})
        if event.get("type") == "turn_context":
            contexts[payload["turn_id"]] = (payload.get("model"), payload.get("effort"))
        if event.get("type") != "token_usage_record":
            continue
        key = payload.get("response_id")
        usage = {field: payload.get("usage", {}).get(field, 0) for field in FIELDS}
        model, effort = contexts.get(payload.get("turn_id"), (None, None))
        if not key or model not in RATES or any(type(v) is not int or v < 0 for v in usage.values()):
            raise ValueError("unattributed or invalid native usage")
        if usage["cached_input_tokens"] > usage["input_tokens"] or usage["reasoning_output_tokens"] > usage["output_tokens"]:
            raise ValueError("invalid token subsets")
        value = (model, effort, usage)
        if key in responses:
            if responses[key] != value:
                raise ValueError("conflicting native response usage")
            continue
        responses[key] = value
        total = totals.setdefault(model, {field: 0 for field in FIELDS})
        for field in FIELDS:
            total[field] += usage[field]
    if not responses:
        raise ValueError("native usage unavailable")
    return {"thread_id": thread_id, "responses": len(responses), "by_model": totals,
            "efforts": sorted({v[1] for v in responses.values()}),
            "estimated_standard_credits": sum(credit_estimate(model, usage) for model, usage in totals.items()),
            "source": {"path": str(Path(path).resolve()), "sha256": hashlib.sha256(data).hexdigest()},
            "meaning": "Measured tokens; estimated Standard credits, not billed usage or subscription allowance."}
