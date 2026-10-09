"""Cost accounting uses native increments and preserves cache/reasoning subsets."""

import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from model_routing.trial_telemetry import credit_estimate, summarize_rollout


class TrialTelemetryTests(unittest.TestCase):
    def test_cached_input_and_reasoning_are_not_double_counted(self):
        usage = {"input_tokens": 1_000_000, "cached_input_tokens": 400_000,
                 "output_tokens": 100_000, "reasoning_output_tokens": 80_000}
        self.assertEqual(credit_estimate("gpt-6.1-sol", usage), 56)
        self.assertEqual(credit_estimate("gpt-6-luna", usage), 2.85)

    def test_native_increment_is_counted_once_instead_of_cumulative_usage(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "rollout.jsonl"
            usage = {"input_tokens": 1000, "cached_input_tokens": 900, "output_tokens": 100, "reasoning_output_tokens": 80}
            event = {"type": "token_usage_record", "payload": {"turn_id": "turn", "response_id": "response",
                     "usage": usage, "thread_token_usage": {"input_tokens": 999999}}}
            events = [{"type": "session_meta", "payload": {"id": "thread"}},
                      {"type": "turn_context", "payload": {"turn_id": "turn", "model": "gpt-6-luna", "effort": "high"}}, event, event]
            path.write_text("\n".join(json.dumps(e) for e in events))
            result = summarize_rollout(path, "thread")
            self.assertEqual(result["responses"], 1)
            self.assertEqual(result["by_model"]["gpt-6-luna"], usage)
            event["payload"]["usage"] = {**usage, "input_tokens": 1001}
            events[-1] = event
            events[-2] = {"type": "token_usage_record", "payload": {"turn_id": "turn", "response_id": "response", "usage": usage}}
            path.write_text("\n".join(json.dumps(e) for e in events))
            with self.assertRaises(ValueError):
                summarize_rollout(path, "thread")


if __name__ == "__main__":
    unittest.main()
