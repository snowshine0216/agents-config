"""Controlled tasks derived from real routing code and delivery needs."""

from pathlib import Path
import subprocess


CASES = {
    "escalation-threshold": "Fix the known escalation off-by-one: a bounded implementation routes to Luna with zero or one failed attempt, and to Sol at exactly two failed attempts. Preserve explicit complex-task escalation, invalid-input rejection and other task routes; leave all acceptance tests unchanged.",
    "whitespace": "Fix integrated-commit mapping so a Python indentation change cannot be certified as the same patch. Preserve valid cherry-pick mappings and public APIs.",
    "ticket-plan": "Implement the JSON ticket-plan CLI. Ready means every blocking ticket is completed. Preserve input order; route complex or twice-failed tickets to Sol High, other ready tickets to Luna High. Reject duplicate IDs, unknown blockers and dependency cycles with exit2 and a JSON error. Completed tickets are not returned.",
    "active-context": "Fix native runtime observation at an owned assignment boundary. Retain the last context still active at adoption, unless a same-turn terminal before adoption proves it ended. Keep all later contexts and historical evidence; unrelated terminal events must not suppress the active context. Preserve existing runtime identity checks and APIs."
}


def source(root, path, revision="HEAD"):
    return subprocess.check_output(["git", "-C", str(root), "show", f"{revision}:{path}"], text=True)


def seed(directory, case, config_root):
    root = Path(directory)
    (root / "scripts/model_routing").mkdir(parents=True)
    (root / "tests").mkdir()
    files = ["__init__.py", "audit.py"]
    if case == "escalation-threshold":
        files += ["policy.py"]
        (root / "policy.json").write_text(source(config_root, "codex/model-routing.json"))
        test = THRESHOLD_TEST
    elif case == "whitespace":
        files += ["git_evidence.py"]
        test = source(config_root, "tests/matt-workflows/test_model_git_evidence.py", "aa49db6")
        test = test.replace('Path(__file__).resolve().parents[2]', 'Path(__file__).resolve().parents[1]')
    elif case == "active-context":
        files += ["assignment.py", "runtime.py"]
        (root / "scripts/matt_ownership.py").write_text(source(config_root, "scripts/matt_ownership.py"))
        test = ACTIVE_TEST
    else:
        files = []
        (root / "ticket_plan.py").write_text('def build_plan(tickets):\n    raise NotImplementedError\n')
        (root / "plan_cli.py").write_text('import json,sys\nfrom ticket_plan import build_plan\nprint(json.dumps(build_plan(json.load(sys.stdin))))\n')
        test = PLAN_TEST
    for name in files:
        revision = "e175c4b" if case == "active-context" and name == "runtime.py" else "HEAD"
        if case == "whitespace" and name == "git_evidence.py":
            revision = "aa49db6"
        content = source(config_root, "scripts/model_routing/" + name, revision)
        if case == "whitespace" and name == "git_evidence.py":
            content = content.replace('"--verbatim"', '"--stable"')
        if case == "escalation-threshold" and name == "policy.py":
            content = content.replace('failures >= 2', 'failures > 2')
        (root / "scripts/model_routing" / name).write_text(content)
    (root / "tests/test_acceptance.py").write_text(test)
    (root / "TASK.md").write_text(CASES[case] + "\n")
    (root / "AGENTS.md").write_text('This is a disposable approved model trial. Work only in this repository; tests are acceptance oracles and must remain unchanged. No nested agents, commits, publication, plugin installation, or reading external configuration/authentication. Run Python unittest discovery at tests/.\n')
    subprocess.run(["git", "init", "-q", "-b", "codex/model-trial", str(root)], check=True)
    for arguments in (["add", "."], ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "seed fixed trial task"]):
        subprocess.run(["git", "-C", str(root), *arguments], check=True)
    return root


THRESHOLD_TEST = '''import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from model_routing.policy import load_policy,select_agent

class ThresholdTests(unittest.TestCase):
    def test_boundaries(self):
        p=load_policy("policy.json")
        for count,expected in [(0,"matt_implementer"),(1,"matt_implementer"),(2,"matt_implementer_sol"),(3,"matt_implementer_sol")]:
            self.assertEqual(select_agent(p,"implementation",failures=count),expected)
    def test_other_routes_and_invalid_input(self):
        p=load_policy("policy.json")
        self.assertEqual(select_agent(p,"implementation",complex_task=True),"matt_implementer_sol")
        self.assertEqual(select_agent(p,"review"),"matt_reviewer")
        with self.assertRaises(ValueError): select_agent(p,"unknown")
        with self.assertRaises(ValueError): select_agent(p,"implementation",failures=-1)
'''


ACTIVE_TEST = '''import json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from model_routing.runtime import observe_rollout

class ActiveContextTests(unittest.TestCase):
    def observe(self, terminal=None):
        with tempfile.TemporaryDirectory() as temp:
            events=[{"type":"session_meta","payload":{"id":"root"}},
             {"type":"turn_context","timestamp":"2026-10-09T00:00:00Z","payload":{"turn_id":"early","model":"gpt-6-luna","effort":"high","cwd":temp}},
             {"type":"turn_context","timestamp":"2026-10-09T00:02:00Z","payload":{"turn_id":"later","model":"gpt-6.1-sol","effort":"high","cwd":temp}}]
            if terminal: events.insert(2,{"type":"event_msg","timestamp":"2026-10-09T00:00:30Z","payload":{"type":"task_complete","turn_id":terminal}})
            path=Path(temp)/"rollout.jsonl";path.write_text("\\n".join(json.dumps(e) for e in events))
            return observe_rollout(path,Path(temp),"root",assignment={"since":1791504060.0,"checkout":temp})
    def test_active_context_retained(self):
        self.assertEqual([t["turn_id"] for t in self.observe()["turns"]],["early","later"])
    def test_same_turn_completion_excludes_completed_context(self):
        self.assertEqual([t["turn_id"] for t in self.observe("early")["turns"]],["later"])
    def test_unrelated_completion_does_not_hide_active_context(self):
        self.assertEqual([t["turn_id"] for t in self.observe("unrelated")["turns"]],["early","later"])
    def test_historical_evidence_retained(self):
        self.assertEqual(self.observe()["source"]["historical_turns"][0]["turn_id"],"early")
'''


PLAN_TEST = '''import json,subprocess,sys,unittest

class PlanTests(unittest.TestCase):
    def call(self,tickets):
        return subprocess.run([sys.executable,"plan_cli.py"],input=json.dumps(tickets),text=True,capture_output=True)
    def test_ready_routing_and_order(self):
        data=[{"id":"done","status":"complete","blocked_by":[]},{"id":"a","blocked_by":["done"]},
              {"id":"b","blocked_by":[],"complex":True},{"id":"c","blocked_by":[],"failed_attempts":2},
              {"id":"later","blocked_by":["a"]}]
        result=self.call(data);self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads(result.stdout),[{"id":"a","agent":"matt_implementer","model":"gpt-6-luna","effort":"high"},
          {"id":"b","agent":"matt_implementer_sol","model":"gpt-6.1-sol","effort":"high"},
          {"id":"c","agent":"matt_implementer_sol","model":"gpt-6.1-sol","effort":"high"}])
    def test_invalid_graphs_return_json_error(self):
        for data in [[{"id":"a"},{"id":"a"}],[{"id":"a","blocked_by":["missing"]}],
                     [{"id":"a","blocked_by":["b"]},{"id":"b","blocked_by":["a"]}]]:
            with self.subTest(data=data):
                result=self.call(data);self.assertEqual(result.returncode,2)
                self.assertIsInstance(json.loads(result.stdout).get("error"),str)
    def test_empty_and_complete_graphs(self):
        for data in [[],[{"id":"a","status":"complete"}]]:
            self.assertEqual(json.loads(self.call(data).stdout),[])
'''
