# LLM judges

Read this only when code cannot decide a rule.

Follows ideas from the course "Evaluating AI Systems" by Marina Wyss (github.com/MarinaWyss/evaluating-ai-systems), in our own words.

## Types

| Type | The judge sees | Use when |
|---|---|---|
| Pointwise | One output | Gating on a rule. The default |
| Pairwise | Two outputs | Choosing between two versions |
| Reference-guided | Output and a known good answer | A reference exists |

## The prompt

In order:

1. Say it is a judge.
2. Describe the app.
3. Name one failure mode.
4. Give the PASS and FAIL rules from the rubric.
5. Show examples of both, from the train split only.
6. Ask for the reasoning first, then the verdict.

Details and examples: [write-judge-prompt.md](../upstream/write-judge-prompt.md).

Fill it from the rubric. The script prints the prompt, writes nothing and calls no model:

```sh
node ~/.agents/skills/eval/scripts/judge-prompt.mjs --project DIR --failure-mode ID --trace TRACE_ID
```

`--trace` adds a labelled train trace as an example and may repeat. The script refuses a blocked judge, a dev or test trace, and a rubric example that is the output of one.

The prompt ends with the slot `__OUTPUT_JSON__`. The evaluator fills it with one line of JSON with `<` and `>` escaped, so the output cannot close its data block:

```js
const data = JSON.stringify(output).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
const filled = prompt.replace('__OUTPUT_JSON__', () => data);
```

## Gates

| Stage | Needs |
|---|---|
| Plan | Nothing. Record how many labels exist |
| Draft | 20 human PASS and 20 human FAIL for this failure mode. Below that the judge is blocked: build no prompt |
| Trust | 50 of each in total across train, dev and test. TPR and TNR on test at least 80%, aim above 90% |

An untrusted judge is advisory. It cannot make a report green. Trust is computed from labels and judge verdicts, as set out in [contracts.md](../contracts.md).

## Alignment

1. Settle the criteria.
2. Label data and split it into train, dev and test.
3. Iterate on dev. Read every disagreement.
4. Change one thing, then rerun dev. Repeat until good enough.
5. Freeze the prompt and model.
6. Run test once.

If test fails, fix one thing and test again on traces the judge has not seen.

## Numbers to report

PASS is the positive label.

| Number | Question it answers |
|---|---|
| TPR | Of human PASS, how many did the judge pass? |
| TNR, the same as recall on FAIL | Of human FAIL, how many did the judge fail? Report it once, with both names |
| Precision on FAIL | Of the judge's FAIL, how many were really FAIL? |

`node evals/metrics.mjs` prints them with counts and a Wilson 95% interval, per split, and agreement between two labelers. An undefined number is `null` with a reason. It uses the report's trust rule.

Trust is decided on TPR and TNR. Method: [validate-evaluator.md](../upstream/validate-evaluator.md). It advises against precision and recall for the trust decision, so show precision only as extra information. Its Python libraries need approval to install.

## Biases

| Bias | Guard |
|---|---|
| Position | In pairwise, run both orders |
| Verbosity | Tell the judge length is not quality, and include short PASS examples |
| Self-preference | Prefer a judge model from another family than the generator |
| Distillation | A small judge trained on a big one inherits its biases. A smaller distilled judge is cheaper, not an independent second opinion |

## Cost and records

Start with the most capable judge, then try cheaper ones against the same dev set. Pin the model and prompt version. Store both, with the rubric version, beside every score. Name each metric after its rubric, not "quality". Judge calls are paid calls and need their own approval.
