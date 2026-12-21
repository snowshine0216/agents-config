---
name: eval
description: Run, plan or implement a local eval. Use when the user asks to eval, evaluate or 评测 a capability. Hidden; the shared router or $eval loads this file.
disable-model-invocation: true
---

# Eval

Use this for “eval”, “evaluate”, “评测” and `$eval`. Do not use it for JavaScript `eval()`, a quoted command, or a filename.

Pin: `ai-evals-course/evals-skills` at `80d5f7b0127c7572ed9e9339937adbfd7240ffeb`. Load those skills unchanged. If the matching specialist is clear, load it directly. Otherwise load `evals-start`. Do not copy its decision tree here.

## Modes

1. Resolve the project, mode, allowed operations and evidence first.
2. **run** — execute the project's native eval command. If none exists, run `node ~/.agents/scripts/eval/suite.mjs --mode run --project .` from the project. Read-only apart from run artifacts. If the target is unclear, list available suites and ask. Never fall through to a feature build.
3. **plan** — return cases, fixtures, rubric and limits. Write nothing. Make no live calls. The disposable suite command is `node ~/.agents/scripts/eval/suite.mjs --mode plan --project .`.
4. **implement** — only when asked to implement an eval. Build the smallest native offline suite: a known defect, a valid alternative, component and journey checks, and a rerun command. Leave product behavior unchanged. If the project has no harness, write it with `node ~/.agents/scripts/eval/suite.mjs --mode implement --project .`.

## Rules

- Start with deterministic checks. Use a judge only after the plan's calibration floors.
- Missing critical evidence is `UNPROVEN`. A zero-case run is not a pass.
- Live spend stays zero until the owner authorizes a budget.
- Replay never starts interactive review, synthetic data, a new evaluator or a judge.
- If a specialist is missing, name the gap and continue any native checks that still run.
