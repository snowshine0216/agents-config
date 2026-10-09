# Codex model routing

Use this policy before a Codex planning or review decision, workflow coordination, or subagent dispatch. The user approved [the design](model-routing-design.md) on 2026-10-09. Resolve the configuration root from `AGENT_CONFIG_ROOT` when set, otherwise `~/.agents`, consistent with the main workflow. It applies to Codex; other clients retain their existing model controls. Native Matt plugin files stay pristine.

## Read the actual controls

The canonical role settings live in [codex/model-routing.json](../../codex/model-routing.json); version-controlled definitions live in [codex/agents](../../codex/agents). Installed copies are under `~/.codex/agents/`. Each role pins model and effort. `agents/openai.yaml` controls skill metadata, not models. A directly invoked skill runs on the active session model; calling another skill does not change it.

Keep the main default Sol High, Plan mode High, native `/review` on Sol, unspecified children Sol High, and at most three children. During implementation run at most two implementers concurrently; reserve capacity for serialized integration. Every nested dispatch uses the same shared limit. Read actual thread settings at entry rather than infer them from config defaults. Plan-mode effort does not automatically apply to to-spec or other planning skills in ordinary chat. Native review_model does not set Matt reviewer models.

## Dispatch

Classify the task, select its configured agent, and record one sentence explaining the choice. Consult the registry with:

```sh
python3 "${AGENT_CONFIG_ROOT:-$HOME/.agents}/scripts/matt_model_routing.py" select implementation
python3 "${AGENT_CONFIG_ROOT:-$HOME/.agents}/scripts/matt_model_routing.py" select implementation --failed-attempts 2
```

Use a Python interpreter version 3.11 or newer for these commands.

- Decisions: use matt_planner (Sol High) for wayfinder decisions, grill-with-docs, to-spec, to-tickets, domain/architecture design, and substantive diagnosis. matt_coordinator (Sol Medium) coordinates accepted work; use Sol High when ambiguity or integration requires it.
- Implementation: use matt_implementer (Luna High) for one bounded ticket; use matt_implementer_sol (Sol High) for complex or escalated work.
- Facts: use matt_explorer (Luna High) for narrow code/documentation exploration. Use matt_formatter (Luna Medium) to format existing facts; Sol owns decisions and evidence interpretation.
- Integration: use matt_merger (Sol Medium); use matt_merger_high (Sol High) for substantive conflicts. Honor the existing checkout ownership and common Git lock; a model role grants no ownership itself.
- Review: run independent matt_reviewer (Sol High) instances for Standards and Spec; Ship also runs an adversarial instance. Select matt_reviewer_xhigh only with a recorded difficulty reason. Reviewers investigate relevant code paths and original requirements, not only changed lines.

If this runtime supports named custom roles, select the exact configured role. If it exposes only model/effort arguments, pass both explicit registry values on a fresh or bounded-context spawn and record the role identity separately. A full-history fork that inherits settings is unsuitable for changing models. Verify native observations before accepting the result. A role file can override explicit spawn settings; escalate by selecting a different configured role.

## Coordinator authority

The coordinator may autonomously choose Luna or Sol implementers; increase effort within configured roles; reduce concurrency; assign a fresh owned repair worker; and retry an unavailable cheap model with the Sol role, recording the failure and fallback. Escalate unresolved contract/architecture questions, difficult concurrency or recovery, substantial review repairs, and the same unresolved failure after two focused attempts. One ordinary failing test does not require escalation.

Keep required decisions and reviews on Sol. Persistent policy or agent-file changes are a separate accepted task. Terra, Astra, Max, and Ultra are outside automatic routing. Scope, credentials, destructive actions, checkout authority, and release gates remain governed by existing policy. Explicit user model instructions take precedence; record any departure and report its effect on normal routing verification rather than silently ignoring it.

## Direct invocation

An implement session may run on Luna, but its review axes must use Sol. Standalone code-review uses Sol reviewers. Planning research can use Luna while Sol performs synthesis. Before implement-spec or Ship coordination, verify a Sol coordinator is active. If the current session is Luna, establish a scoped Sol coordinator through supported runtime controls before substantive decisions or release mutations. Preserve ownership/lease identity; delegation never transfers a checkout token. If the runtime cannot establish the required role, report that limitation and leave a handoff; do not claim a model switch or completed review.

## implement-spec

Read the approved spec, tickets, graph, and test seams. Record the expected ticket IDs and classify the ready frontier. Register each worker's checkout before dispatch. Supply context pointers, ownership identity, base revision, and acceptance/evidence requirements. Collect exact commits and executed proof. Integrate one worker at a time through the existing ownership route; check the integrated result before releasing dependent tickets.

After all expected tickets are complete, run independent Sol Standards and Spec review at the same fixed base and candidate. Repair important in-scope findings using a fresh owned worker; repeat affected checks and review at the resulting revision. Keep PRs draft during execution under local routing policy. Remove only registered worktrees. Check the routing receipt before declaring completion.

## Ship

Ship still requires explicit human invocation. Verify Sol coordination at entry. Step 8 uses Sol Standards and Spec reviewers; step 9 uses an independent Sol adversarial reviewer. Bounded repair can use Luna; complex repair uses Sol. Workers receive only their own checkout authority. Preserve exact-head, protection, checks, and review gates. Run the routing completion audit for the final candidate before release mutations. Any later behavior change invalidates affected checks and reviews.

## Runtime evidence and completion

Maintain a schema-1 JSON run record outside tracked product files, under the workflow's existing state directory or `.scratch/model-routing/<run>/record.json`. See [the record example](../../codex/model-routing-record.example.json). Record expected ticket IDs, task IDs, configured role, reason, thread ID, rollout pointer and applicable turn IDs, checkout/base, timestamps, returned commit, acceptance evidence, and commands/results. Mark failed replaced implementation attempts `superseded` with failure evidence; only successful attempts count as completed tickets. Record passing review dispositions after repairs. Use runtime session files rather than worker claims. Avoid storing prompts, tokens, credentials, or raw tool logs in routing receipts.

The CLI rereads rollout metadata and replaces submitted observations. Missing sources or model/effort fields remain unverified. turn_context proves persisted resolved configuration, not execution/billing telemetry. Use the complete assigned task's turns; cherry-picking a passing turn is not compliance. Local records can be forged and raw spawns can bypass steering; this is an audited completion boundary, not a security mechanism.

```sh
python3 "${AGENT_CONFIG_ROOT:-$HOME/.agents}/scripts/matt_model_routing.py" check
python3 "${AGENT_CONFIG_ROOT:-$HOME/.agents}/scripts/matt_model_routing.py" audit /absolute/record.json --checkout /absolute/repository --output /absolute/receipt.json
```

A verified audit requires Sol coordination for implement-spec/Ship (a direct implement session may use Luna), correctly configured task roles, independent required review axes at the candidate, every expected ticket's acceptance/check/commit evidence, correct worker checkout, recorded task intervals within concurrency limits, and integrated checks at that candidate. A failure blocks a completion/release claim until repaired. Existing test and Git gates are independently necessary; this script does not run tests, authorize Git mutations, or publish.

## Install and validate

Use Python 3.11+. `matt_model_routing.py install` installs owned role definitions and updates only approved config keys, retaining unrelated values and private backups. Foreign role files or ambiguous symlinks stop installation before changes. `check` validates source/installed agreement and the cached model catalog; a catalog entry alone is not a successful model call. Restart/reopen a session to load new configuration; an already-running session is not retroactively updated.

Run the tests with `python3 -m unittest discover -s "${AGENT_CONFIG_ROOT:-$HOME/.agents}/tests/matt-workflows" -p 'test_*.py' -v`. Run the native role rehearsal tool in disposable repositories and record remaining workflow gaps. First retain Sol High as the main default; representative cost/quality trials and optional Sol Medium coordinator launch profiles follow routing validation.
