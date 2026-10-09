"""Pure routing decisions and validation of the canonical role registry."""

import json
from pathlib import Path
import tomllib


KINDS = {"planning", "coordination", "implementation", "exploration", "formatting", "integration", "review"}


def load_policy(path):
    policy = json.loads(Path(path).read_text())
    if policy.get("schema") != 1:
        raise ValueError("unsupported policy schema")
    for role in policy.get("roles", {}).values():
        kinds = set(role.get("kinds", []))
        if not kinds or not kinds <= KINDS or role.get("model") not in {"gpt-6.1-sol", "gpt-6-luna"}:
            raise ValueError("invalid role contract")
        if kinds & {"planning", "coordination", "integration", "review"} and role["model"] != "gpt-6.1-sol":
            raise ValueError("decision/review role must use Sol")
        if "review" in kinds and role.get("model_reasoning_effort") not in {"high", "xhigh"}:
            raise ValueError("review effort must be high or xhigh")
    return policy


def select_agent(policy, kind, *, complex_task=False, failures=0):
    if kind not in KINDS or failures < 0:
        raise ValueError("invalid task classification")
    route = policy["routes"][kind]
    escalate = complex_task or (kind == "implementation" and failures >= 2)
    return route["escalated" if escalate else "default"]


def check_agents(policy, directory, catalog=None):
    issues = []
    for name, expected in policy["roles"].items():
        try:
            actual = tomllib.loads((Path(directory) / f"{name}.toml").read_text())
            for field in ("name", "model", "model_reasoning_effort"):
                if actual.get(field) != expected.get(field, name):
                    issues.append(f"{name}: {field} mismatch")
            if not actual.get("description") or not actual.get("developer_instructions"):
                issues.append(f"{name}: missing instructions")
            if catalog is not None:
                levels = catalog.get(expected["model"], set())
                if expected["model_reasoning_effort"] not in levels:
                    issues.append(f"{name}: unsupported model/effort")
        except (OSError, ValueError) as error:
            issues.append(f"{name}: {error}")
    for route in policy["routes"].values():
        if any(role not in policy["roles"] for role in route.values()):
            issues.append("unknown configured route")
    return issues
