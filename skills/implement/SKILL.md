---
name: implement
description: "Implement scoped work from a user request or one approved active-stage implementation-plan packet."
disable-model-invocation: true
---

# Implement

Implement one scoped unit of work. In staged mode, execute one approved active stage; planning, evidence acceptance, integration, and later stages remain separate decisions.

## Mode selection

Ordinary non-stage work remains valid when no active-stage packet is supplied. Implement the user's scoped spec or tickets without requiring an explicit no-plan declaration, staged packet, or packet gate. Use the repository's ordinary test and review workflow.

When the user, plan, or handoff identifies staged work, the staged entry gate below is mandatory; absence of its packet blocks implementation rather than selecting ordinary mode.

## Staged entry gate

Read the approved plan and only the active stage's needed dependency contracts. Require a packet containing:

- active stage ID, verbatim milestone, integration target, and expected branch;
- exact work-item IDs and requirement IDs;
- owned paths and protected foreign paths;
- named RED and GREEN tests with concrete outcomes and literal commands;
- required evidence, rollback, dependencies, and non-goals;
- the approved packet's passing structural readiness checker result, resolved cold-implementer review, resolved cross-stage review, and user plan approval;
- the expected branch, configured and loaded model identity, and a valid start-stage receipt;
- predecessor merge/handoff receipt, or an explicit approved initial-stage exception;
- a Stage closure gate hook with literal argv, cwd, contract path, receipt path, evidence root, and the expected typed schema, status, plan/packet/contract digests, and empty issues for later consumers.

Verify the current checkout, expected branch, configured and loaded model, approved packet digest, structural readiness checker result, independent review resolutions, user plan approval, and start-stage receipt before code work. A mismatch, missing field, unresolved review, or non-ready structural result blocks implementation.

The packet must carry the Stage closure gate hook so Ship and stage-done can execute it after code, tests, evidence capture, and user evidence acceptance. Implement must not execute or require a ready result from the final closure gate before code work: the closure receipt depends on those later outcomes, so doing so would create an impossible cycle.

If a material choice or packet binding is missing, return the exact work-item ID and unresolved planning gap to the parent. Routine local implementation choices are allowed only when they preserve the approved behavior and contracts.

## Execute

Use TDD at the named seams: demonstrate the scoped RED, make the minimum GREEN change inside owned paths, and run the literal focused checks. Preserve unrelated work and report any protected-path overlap instead of rewriting it.

Return changed files, RED/GREEN output, verification evidence, and unresolved claims to the parent. A child result is not stage acceptance. The parent owns review, evidence acceptance, commit, integration, and handoff.

## Terminal stop

Stop after returning the active stage result. Never start a second stage, commit automatically, merge, ship, or reinterpret a later milestone in this session.
