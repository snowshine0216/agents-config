# Agents and traces

Read this when the capability has components, tools, several turns or several agents.

Follows ideas from the course "Evaluating AI Systems" by Marina Wyss (github.com/MarinaWyss/evaluating-ai-systems), in our own words.

## Components

Score the final outcome and each part separately, so you know where a failure starts.

| Part | Check |
|---|---|
| Retrieval | Recall and ranking metrics. See [evaluate-rag.md](../upstream/evaluate-rag.md) |
| Generation | Is every claim supported by what was retrieved? |
| Tools | Right tool, right arguments, result used correctly |
| End to end | Did the user get what was asked for? |

An action goes wrong in four ways: wrong action, wrong details, missing step, prohibited action.

## Outcome before path

Check the end state first, then the path. A forbidden action fails even when the end state is right.

For the path, look for: steps that work (good), right steps in the wrong order, and a result obtained but not carried forward.

| Metric | Meaning |
|---|---|
| Task success | The end state is correct |
| Trajectory efficiency | Shortest known path divided by steps taken. Undefined when the shortest path is unknown |
| Redundancy | Unneeded actions divided by all actions |
| Step accuracy | Correct observable decisions divided by decidable ones. Hidden reasoning is not recorded |

## What production should log

Code version, model snapshot, prompts, parameters, tool calls, outputs, retrieved data, errors, guardrail actions, tokens, cost and latency. Exact format: [contracts.md](../contracts.md).

## Conversations

Start with one PASS or FAIL for the whole conversation.

**Grader warning: the evidence may be earlier.** An action at turn 6 can look wrong on its own when the lookup that justifies it happened at turn 2. Always grade with the whole history.

Then look for two failures across turns:

- **Instruction drift:** it forgets an instruction. For example, it was told to wait, then acts two turns later.
- **Context loss:** it forgets a fact. For example, it asks again for an order number already given.

| Test type | How | Watch |
|---|---|---|
| Single turn | Shrink the failure to one message when you can. Cheapest | |
| N-1 replay | Give the recorded history and generate only the next turn | History may not match the new version |
| Simulated user | A model plays the user | Needs a turn cap and an approved budget |

## Several agents

A checklist for reading traces. It says nothing about how often each happens.

- **System design:** repeating steps, not knowing when to stop, ignoring the task spec.
- **Misalignment:** the reasoning an agent states does not match its action, or it goes ahead without asking for clarification.
- **Verification:** checking the wrong thing, not checking at all, or stopping too early.
