# Work-item template

Use this shape in the plan's `implementation-plan/v1` JSON index. Replace every placeholder; remove optional examples that do not apply.

```json
{
  "id": "S1.1",
  "stage": "S1",
  "requirementIds": ["R1"],
  "currentOwner": {
    "paths": [{"path": "src/current-owner.mjs", "status": "existing"}],
    "functions": ["currentOwnerFunction"]
  },
  "currentBehaviorEvidence": [{
    "source": {"path": "test/current-owner.test.mjs", "status": "existing"},
    "observation": "Observed current behavior and exact test or probe result.",
    "provenance": "Revision plus named test/probe and capture identity."
  }],
  "expectedBehavior": "Observable success, failure, and unknown behavior.",
  "redTest": {
    "path": {"path": "test/new-regression.test.mjs", "status": "proposed"},
    "name": "descriptive discovered test name",
    "input": "Concrete fixture, action, and preconditions.",
    "assertion": "Observable comparison performed by the test.",
    "expected": "Exact failure observed before the production change.",
    "runnerCommand": "node --test test/new-regression.test.mjs",
    "greenExpected": "Exact passing value, state, error, or rendered result after the production change."
  },
  "greenChange": {
    "files": [{"path": "src/current-owner.mjs", "status": "existing"}],
    "functions": ["currentOwnerFunction"],
    "callers": ["named call site or request"],
    "consumers": ["named downstream reader, view, or artifact"]
  },
  "contract": {
    "schema": "contract-name/v1",
    "fields": [{
      "name": "fieldName",
      "semanticIdentity": "contract.stable-concept-id",
      "definition": "Human-readable definition for semantic review.",
      "consumers": ["named consumer and use"]
    }],
    "identity": "Identity, join, and digest rules.",
    "states": ["ready", "missing"],
    "unknowns": "Unknown, missing, and conflict behavior.",
    "compatibility": "Migration and mixed-version behavior."
  },
  "verification": {
    "commands": ["node --test test/new-regression.test.mjs"],
    "expectedTests": ["descriptive discovered test name"],
    "evidence": [{"path": "output/s1/result.json", "status": "proposed"}]
  },
  "rollback": "Bounded reversal and retained evidence/source.",
  "dependencies": [
    {"type": "work-item", "itemId": "S0.1"},
    {
      "type": "research-prerequisite",
      "id": "RP1",
      "capability": "Provider capability required by this item.",
      "evidenceRequired": "Official/local proof that establishes the capability."
    }
  ],
  "openDecisions": []
}
```

Add every path reference to the plan-level `pathIndex` with the same status. For an unresolved decision use `{"id":"D1","owner":"product","question":"…","material":true}`; the checker will keep the item blocked.
