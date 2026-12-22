# Choosing evals

Read this at steps 1 to 3, when deciding what to measure and how.

Follows ideas from the course "Evaluating AI Systems" by Marina Wyss (github.com/MarinaWyss/evaluating-ai-systems), in our own words.

## Why this is hard, and what to do about it

| Problem | What it means for the plan |
|---|---|
| Many answers are good | State rules and accept valid alternatives. Do not compare with one string |
| Quality has several sides: accuracy, helpfulness, safety, tone | One rule per side that matters |
| Judging often needs language understanding | Use code where possible, then people, then a checked judge |
| Pipelines fail silently | Record the start and end of every step. See [agents-and-traces.md](agents-and-traces.md) |
| Outputs are not repeatable | Keep recordings for replay. Declare a trial count for live runs |

## What to evaluate

Cover each area, or mark it not applicable with a reason.

| Area | Question |
|---|---|
| Domain | Are the facts and business rules right? |
| Generation | Is the produced thing usable: it runs, parses, reads well? |
| Instructions | Did it do what the prompt and user asked, and nothing forbidden? |
| Cost | What may one run and one request spend? |
| Latency | How long may a request take? |

Cost and latency always get hard ceilings.

## How rigorous to be

Ask who is hurt by a wrong answer, how often it happens, and whether it can be undone. A private prototype needs a few code checks and a reading habit. Customer-facing or irreversible actions need held-out data, checked judges and regression cases.

## Four ways to evaluate

| Method | Good for | Weak at |
|---|---|---|
| Code check | Free, instant, repeatable | Only narrow, objective rules |
| Expert review | New or subtle failures, ground truth | Slow |
| LLM judge | Meaning, tone, support, at volume | Costs money and must be checked against expert labels |
| Real outcomes and A/B tests | Whether users are better off | Needs traffic and time, and says little about why |

Use code for every rule it can decide. For the rest, experts label first. Add a judge only when those labels exist and there is too much to review by hand.

How to write each: [write-code-eval.md](../upstream/write-code-eval.md), [write-judge-prompt.md](../upstream/write-judge-prompt.md). Retrieval systems: [evaluate-rag.md](../upstream/evaluate-rag.md).

## Five shapes

| Capability | Starting check |
|---|---|
| SQL generator | Run the query and compare the result rows |
| Ticket router | Exact match on the team, reported per team |
| Meeting summarizer | Reference summaries, a judge for unsupported points, spot checks by people |
| Reply drafter | People rate a sample, then a judge that is checked against them |
| Trip booking agent | Check the booking and dates first, then count the steps |

## No data yet

Use [generate-synthetic-data.md](../upstream/generate-synthetic-data.md) after the owner approves. Label synthetic cases as synthetic.
