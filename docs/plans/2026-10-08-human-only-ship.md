# Plan: Human-only ship workflow that merges to main

## Context (required)

`skills/ship/SKILL.md:1-28` exposes trigger phrases and says to proactively run the skill when code is ready. Its final step creates a PR/MR but does not merge it. `skills/ship/workflow/00-detect-platform.md:18-40` selects a discovered/default base and can fall back to `master` or `main`. `skills/ship/workflow/15-create-pr.md:15-81` creates or updates a PR/MR against that dynamic base and then stops.

## Decisions likely to change (required)

| Decision | Chosen | Alternative | Reversal cost |
|---|---|---|---|
| Invocation | Set Codex's `agents/openai.yaml` policy to `allow_implicit_invocation: false`; remove model trigger metadata and proactive claims. | Leave implicit matching enabled and constrain it only in prose. | Re-enabling model invocation requires changing the policy and rechecking every invocation path. |
| Landing branch | Pin all base and target behavior to `main`; stop when `origin/main` cannot be verified. | Follow the repository default branch or fall back to `master`. | Changing the landing branch later requires updating detection, PR retargeting, and merge instructions together. |
| Landing action | After create/update, merge immediately only when the target is unprotected, required checks and human review pass, and the final reviewed head SHA matches; GitHub uses the direct synchronous merge endpoint. | Leave every PR/MR open, or use auto-merge/queue behavior. | Changing this policy affects the final workflow step and its safety gates. |
| Existing requests | Match requests by source repository and branch; finish early when the current source SHA is merged into `main`, reporting any duplicate open request without mutating it; explicitly target every host CLI/API call at the `origin` project. | Select by branch name alone, replay completed merges, or rely on implicit host context. | Changing this requires revisiting request identity, completed-run handling, and retargeting across both hosting CLIs. |

## Assumptions & open questions (required)

- Codex's `allow_implicit_invocation: false` policy blocks implicit selection; the human can still explicitly invoke `$ship`.
- GitHub and GitLab CLIs are the supported hosted merge paths. Their reviewed CLI options are available as noted in the task.
- Automatic PR/MR operations require `origin` fetch and push URLs to resolve to the same project; separate fork remotes stop before shipping.
- Human approvals, required checks, protected-branch rules, or merge-queue requirements can remain unsatisfied; in those cases the request stays open and the exact gate is reported.
- Host merge APIs bind the reviewed source SHA but do not atomically bind the target branch. The final target check runs directly before merge; any known concurrent retarget leaves the request open for a human.
- No open questions block implementation.

## Out of scope (required)

- Changing any workflow step other than platform/base detection and the final PR/MR step.
- Changing the PR/MR title or body template, versioning policy, tests, or review workflow.
- Pushing commits directly to `main`, using admin bypass, enabling pending auto-merge, or entering a merge queue.

---

## Steps

1. Update `skills/ship/SKILL.md` and add `skills/ship/agents/openai.yaml` so Codex requires explicit user invocation; update stop conditions, rerun behavior, step table, and final output.
2. Update `skills/ship/workflow/00-detect-platform.md` to verify remote `main`, finish early for an already-merged current head, and set `main` as the base without fallback.
3. Update `skills/ship/workflow/15-create-pr.md` to identify requests by source repository, target and merge only to `main`, preserve the body/title shape, and report merge or remaining-gate results.

## Verification (required)

### Automated checks (blocking)

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | Tracked patch whitespace | `git diff --check -- skills/ship/SKILL.md skills/ship/workflow/00-detect-platform.md skills/ship/workflow/15-create-pr.md` | Exit code 0. |
| A2 | Plan whitespace | `awk '/[[:blank:]]$/ { bad=1; print FNR ":" $0 } END { exit bad }' docs/plans/2026-10-08-human-only-ship.md` | Exit code 0. |
| A3 | Codex user-only invocation policy | `python3 -c 'from pathlib import Path; import yaml; f=yaml.safe_load(Path("skills/ship/SKILL.md").read_text().split("---",2)[1]); p=yaml.safe_load(Path("skills/ship/agents/openai.yaml").read_text()); assert p["policy"]["allow_implicit_invocation"] is False and "disable-model-invocation" not in f'` | The Codex policy parses, disables implicit invocation, and the skill does not rely on an unsupported frontmatter gate. |
| A4 | Main and retarget safeguards | `rg -n 'origin/main|gh pr edit <number> --repo|glab mr update <iid> --repo|verify its target is exactly' skills/ship/workflow/00-detect-platform.md skills/ship/workflow/15-create-pr.md` | Main detection, both explicitly scoped retarget commands, and target postcondition are present. |
| A5 | Protected-branch and queue gate | `rg -n 'branches/main|repository/branches/main|unprotected|merge train|merge queue|mergeCommitAllowed|/pulls/<number>/merge' skills/ship/workflow/15-create-pr.md` | Both platform policy checks, allowed merge-method selection, and the non-queue GitHub direct-merge endpoint are present. |
| A6 | Final reviewed-SHA gate | `rg -n 'run both reviewers from steps 8 and 9 again|REVIEWED_SHA|LOCAL_HEAD_SHA|no checks reported on the|statusCheckRollup \| type == "array" and length == 0|reviewDecision == ""|request head SHA equal|glab mr view <iid> --repo "\$SOURCE_GLAB_REPO" --output json' skills/ship/workflow/15-create-pr.md` | Final review occurs after steps 10–13, GitHub and GitLab require reviewed, local, and request head SHAs to match, empty GitHub check output is accepted only with an empty status rollup, explicit blocking review states fail, merge is SHA-bound, and GitLab metadata reads preserve CLI failure status. |
| A7 | Merged-request idempotency | `rg -n 'merged into.*main.*source SHA equals|source SHA equals the current.*HEAD|actual target' skills/ship/SKILL.md skills/ship/workflow/00-detect-platform.md skills/ship/workflow/15-create-pr.md` | A matching prior merge counts as complete only when it targeted `main`; a different target stops instead of reporting success. |
| A8 | Request source identity | `rg -n 'get-url --all origin|get-url --push --all origin|FETCH_URL_COUNT|PUSH_URL_COUNT|sys.stdin.read|headRepositoryOwner.login|headRepository.name|source_project_id|credential-free URL|--repo "\$SOURCE_GH_REPO"|--repo "\$SOURCE_GLAB_REPO"|--hostname "\$SOURCE_HOST"' skills/ship/workflow/15-create-pr.md` | Exactly one fetch and push URL is required for the same project, every GitHub/GitLab operation targets the explicit `origin` host/project, remote credentials stay out of subprocess arguments, GitLab CLI arguments omit embedded credentials, and same-branch requests from other projects are excluded. |
| A9 | Completed-run fast path | `rg -n 'git status --porcelain --untracked-files=all|If an open request exists for the same source SHA|finish before step 3' skills/ship/workflow/00-detect-platform.md` | The already-merged exit requires a clean worktree and runs before the base merge; duplicate open requests stop without mutation. |
| A10 | New metadata whitespace | `awk '/[[:blank:]]$/ { bad=1; print FNR ":" $0 } END { exit bad }' skills/ship/agents/openai.yaml` | The new Codex invocation policy has no trailing whitespace. |

### Eyeball checks (human, evidence pre-captured)

| # | What to look at | How to get there | What "good" looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | Invocation policy and end-to-end PR/MR gates | Read `skills/ship/SKILL.md`, `skills/ship/agents/openai.yaml`, `skills/ship/workflow/00-detect-platform.md`, and `skills/ship/workflow/15-create-pr.md` | Codex implicit invocation is disabled while explicit `$ship` remains available; request lookup is explicitly bound to `origin`; dirty worktrees do not take the completed-run fast path; a current head already merged into `main` exits before the base merge, reporting any open duplicate without changes; pending checks/reviews or policy gates leave requests open; the final target check immediately precedes merge and merge output reports the actual target. | The edited skill files. |

---
