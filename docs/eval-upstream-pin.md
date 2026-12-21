# Upstream eval skills pin

Review date: 2026-12-21. Isolated read of [ai-evals-course/evals-skills](https://github.com/ai-evals-course/evals-skills) at `80d5f7b0127c7572ed9e9339937adbfd7240ffeb`. Upstream files stay unchanged.

## Pin

| Field | Value |
|---|---|
| Repository | `https://github.com/ai-evals-course/evals-skills` |
| Revision | `80d5f7b0127c7572ed9e9339937adbfd7240ffeb` |
| Plugin version | `0.3.1` (`.codex-plugin/plugin.json`) |
| License | Apache-2.0 |
| Authors | Shreya Shankar and Hamel Husain |

## Nine skills

| Skill | Role | Companion files |
|---|---|---|
| `evals-start` | Methodology router when no specialist is clear | `agents/openai.yaml` |
| `eval-audit` | Audit an existing pipeline | `agents/openai.yaml` |
| `error-discovery` | Interactive failure discovery | `review-loop.md`, `agents/openai.yaml` |
| `generate-synthetic-data` | Dimension/tuple synthetic inputs | `agents/openai.yaml` |
| `write-code-eval` | One objective code check | `agents/openai.yaml` |
| `write-judge-prompt` | One binary judge question | `agents/openai.yaml` |
| `validate-evaluator` | Judge calibration, TPR/TNR | `agents/openai.yaml` |
| `evaluate-rag` | Retrieval vs generation evidence | `agents/openai.yaml` |
| `build-review-interface` | Custom labeling UI | `agents/openai.yaml` |

Sibling reference verified from the fetched tree: `error-discovery/SKILL.md` loads `review-loop.md`. `evals-start` routes to the other eight skills and holds no second copy of their workflows.

`skills/evals-start/agents/openai.yaml` sets `allow_implicit_invocation: true`. Installing the upstream skills unchanged would make them eligible for Codex implicit invocation.

## Permissions and side effects observed

- **Network.** `eval-audit` may read an observability MCP (Phoenix, Braintrust, LangSmith, Truesight). `error-discovery` may load CDN scripts for markdown and syntax highlighting. `generate-synthetic-data`, `write-judge-prompt`, `validate-evaluator` and `evaluate-rag` can invoke a model.
- **File writes.** `error-discovery` writes `error_discovery_data/` and serves a local Python `http.server`. Review interfaces persist annotations.
- **Interactive only.** `error-discovery` must not claim a review loop ran in a non-interactive session.
- **Dependencies.** Upstream documents optional `sklearn`, `numpy` and `judgy` for judge calibration. This checkout does not install them.

## Project runners

Upstream ships methodology skills only. It has no Tutor, SQL or other project runner. Native commands stay in each project.

## Supported clients in the upstream tree

Claude plugin manifest, Codex plugin manifest, and a generic `.agents/plugins/marketplace.json`. Runtime discovery in this machine's clients remains **UNPROVEN** until fresh authorized sessions record transcripts.

## Gaps versus the local eval workflow plan

- No read-only “run this existing eval” mode.
- No plan-only mode that forbids writes.
- No protection against JavaScript `eval()`, quoted commands or filenames.
- No Chinese triggers.
- `evals-start` does not prefer a project's native runner.
- Judge skills can start before the local plan's human-label floors.
- A replay request could be misread as `error-discovery` or `eval-audit`.

## Local departures

- Add a short hidden `eval` skill and a shared route. Do not edit Addy's `using-agent-skills`.
- Load a matching upstream skill directly when the need is clear; otherwise load `evals-start`.
- Keep judges off until the plan's calibration floors are met.
- Live spend stays zero until separately authorized.

## Rollback

Keep this pin. A later update must rerun the same routing controls and restore `80d5f7b0127c7572ed9e9339937adbfd7240ffeb` if those controls fail.
