# Approved Codex model-routing design

Approved by the user on 2026-10-09: “approve the design can you save it down to local and go ahead with impelemantion ?” The preceding design, model split, test boundaries, and reversible implementation are accepted. This document records that decision; [model-routing.md](model-routing.md) is the operating policy.

## Problem and outcome

Directly invoked skills run on the active session model. Existing Matt workflows delegate implementation, research, integration, and review, but unspecified agents inherit expensive settings or can inherit an unsuitable cheap model. Keep GPT-6.1 Sol for decisions and review, and use GPT-6 Luna for bounded execution. GPT-5.6 Terra is a benchmark candidate rather than an automatic cost-saving choice.

## Accepted implementation

1. Add one canonical routing policy, reached from existing routing and global Codex instructions; keep the Matt plugin pristine.
2. Install version-controlled custom agents that pin both model and effort. Keep the main default Sol High; Plan mode High; native review Sol; unspecified children Sol High; maximum three children and two concurrent implementation workers.
3. Give the coordinator authority to choose configured roles, escalate Luna work to Sol High, increase review effort to XHigh with a reason, reduce concurrency, and assign repairs. Persistent policy changes, reviewer downgrades, unapproved scope, and release gates remain outside that authority.
4. Route implement-spec through owned workers and serialized Sol integration, followed by independent Sol Standards and Spec review. Preserve approval reuse, checkout ownership, integrated checks, and draft-only execution.
5. Route Ship coordination and all review judgments through Sol. Bounded repairs can use Luna. Preserve explicit Ship invocation, exact-head checks, protected-branch gates, and checkout-bound leases.
6. Cover implement's review, standalone code-review, planning research, and weak-model direct invocation. Selecting a skill is not a model switch. Establish an appropriate coordinator through supported runtime controls rather than claim a switch occurred.
7. Keep requested settings distinct from observed runtime settings. Record task/thread identity, reason, checkout/base, returned commit, checks, and source provenance. Unknown observations remain unverified. Validate completion at the resulting candidate revision.
8. Validate configuration and behavioral rules; rehearse real Codex role selection and precedence in disposable repositories. Report unsupported runtime behavior and remaining evidence gaps accurately.
9. Trial representative real work after routing validation, measuring total usage through acceptance. Sol Medium coordination is optional until that trial justifies it.

## Contracts and tests

- Configuration: native parsing, supported model/effort pairs, pinned roles, safe fallback, preservation of unrelated settings, idempotent installation, plugin preservation.
- Routing: task classification and two-attempt escalation; required reviewer/decision floors; explicit reasons for exceptional roles.
- Evidence: real runtime observations, mismatches, missing axes, stale revision, missing acceptance/integration proof, checkout mismatch, concurrency.
- Rehearsal: Luna implementation with Sol review; two ready workers; escalation; Ship reviewer roles; deliberate mismatch rejection; custom-agent settings win over conflicting spawn arguments.
- Rehearsals establish routing behavior, not production release authority or a measured cost advantage. Disposable fixture operations must not publish or merge main.

## Delivery slices

1. Policy and approved design, plus role definitions and default configuration source.
2. Focused installer, selection, runtime-evidence, and validation tools with fixture tests.
3. Local installation and workflow pointers, including Ship completion checks.
4. Native runtime rehearsals, independent Standards/Spec review, scoped commit, evidence report.

## Boundaries

Runtime role configuration pins settings when selected. Workflow role selection is agent steering; audit is a completion check, not a security boundary preventing arbitrary spawns or forged local files. Do not claim stronger enforcement. No publishing, protected-branch merge, unrelated cleanup, plugin-cache edit, or automatic Terra/Astra/Max/Ultra adoption is authorized here.

## Sources

- [Custom agents and configuration precedence](https://learn.chatgpt.com/docs/agent-configuration/subagents#custom-agents)
- [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference)
- [Skill metadata](https://developers.openai.com/codex/skills)
- [Model guidance](https://learn.chatgpt.com/docs/models)
- [Credit pricing](https://learn.chatgpt.com/docs/pricing#token-rates)
