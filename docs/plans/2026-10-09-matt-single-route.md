# Plan: One active Matt workflow with reversible legacy retirement

## Context (required)

The user is considering Matt's route as the only active planning/implementation route, wants the agent to coordinate ticket execution, and wants fewer decision approvals. Approved by the user on 2026-10-09 after workflow and approval-boundary clarification. This is the active single-route migration plan; it replaces the earlier dual-active-route recommendation. The earlier detailed plan remains historical evidence at `/tmp/2026-10-09-matt-skills-sync-plan.md`; its stage-publication bootstrap is unnecessary if the staged workflow is retired rather than operated.

Verified sources: Matt upstream at b0618bc; personal live main at 0ef7223; current local HEAD at c1cd334. The current checkout remains unchanged. Previous baseline: 120 workflow tests,115 passed,5 failed; archive that evidence rather than pretending the old workflow was healthy.

`grill-with-docs` invokes grilling/domain-modeling; it writes glossary entries and selected ADRs, not a guaranteed complete feature spec. `to-spec` writes requirements, implementation contracts, test boundaries and scope; `to-tickets` writes vertical slices and dependencies. `implement-spec` coordinates all tickets, TDD workers and final two-axis review. `wayfinder` resolves large uncertain decision maps, not a prepared implementation backlog.

## Decisions likely to change (required)

| Decision | Recommended choice | Alternative | Reversal cost |
|---|---|---|---|
| Active process | Matt is the only active discovery/spec/ticket/implementation system | Keep both Matt and strict legacy stages active | Low if full legacy bundle, policies and runtime bindings are archived |
| Persistent feature artifact | Use to-spec for substantive features; size detail to complexity | Depend on conversational understanding alone | Low; missing intent is harder to recover after implementation |
| Ticket coordination | implement-spec for prepared multi-ticket work; implement is a scoped shortcut | Human selects every next ticket | Requires approved worktree/ownership compatibility before activation |
| Approval frequency | One consolidated spec/ticket/test-boundary approval, then autonomous reversible execution; explicit Ship remains release boundary | Approve every design decision and ticket separately | Low text change, material delegation/authority decision |
| Routine choices | Delegate reversible decisions within accepted scope; record decisions and evidence | Ask user about every alternative | Low; material scope changes and irreversible commitments remain exceptions |
| Legacy retirement | Offline archive plus preserved Git checkpoint, manifests and restoration instructions | Delete or leave renamed legacy skills discoverable | Low restoration cost; bundle completeness must be verified |
| Reusable safeguards | Keep frontend QA, review/evidence, diagnosis-only and causal-proof rules as focused shared policy | Keep entire legacy orchestration to retain these | Medium; outcome routing must be behaviorally proven |

## Assumptions & open questions (required)

- The user selected this direction. Preservation, local checkpoints, main reconciliation, plugin activation and reversible legacy retirement are authorized. No release push/PR/main merge is authorized by this approval.
- Existing staged work is completed or explicitly suspended under its current contract before profile retirement; do not change workflows mid-transition.
- Archive legacy stage-done, implementation-plan, customized implement, universal brainstorming and other competing overrides with referenced scripts/templates/evals/metadata. Exact membership comes from the inventory, not guessed deletions.
- Keep Ship as the explicit release tool; it is not part of Matt's upstream plugin. Keep one bug entry and evidence safeguards rather than two user-facing diagnosis workflows.
- Root AGENTS/CLAUDE routing, global templates, plugin duplicates and per-agent discovery must be reconciled too. Archiving only SKILL.md does not retire a process.
- The global checkout/writer policy must change explicitly to support implement-spec workers. Preserve one owner per worker checkout and serialized integration/shared Git mutation; never share the existing checkout-bound repo-wide lease across concurrent workers.
- Matt default skills contain interactive gates. Fewer gates require a concise higher-priority delegation policy that consolidates routine prompts; this is a documented policy adaptation, not stock upstream behavior.

## Out of scope (required)

Running both workflows by default, deleting recovery checkpoints/worktrees, restoring the whole old repository on rollback, auto-merging protected branches, bypassing real capability limitations, or making all decisions without an agreed scope.

## Steps

1. Preserve and reconcile personal live main using the audited snapshot/checkpoint/merge approach, on a nonprotected branch in the current checkout. Retain old Git refs, nonignored bytes, symlink targets, executable modes and runtime path inventory. Exclude credentials from committed/archive configuration.
2. Resolve ownership of existing checkouts and any active legacy packets. Create an offline complete legacy bundle outside discovered skill roots, with hashes and a restoration manifest. Preserve the pre-switch Git checkpoint. Do not create yet another persistent checkout.
3. Define one active route in the steering files: discovery through grill-with-docs; durable spec and tickets for substantive work; implement-spec for coordinated execution; Ship explicitly for release. Remove active pointers to old stage/brainstorming/implementation-plan rules. Preserve useful proof and frontend-verification requirements as focused shared references.
4. Install/activate the pristine Matt plugin after duplicate reconciliation. Keep competing copies inactive in every affected agent runtime. Validate the approved batch topology and worker cleanup before permitting implement-spec execution.
5. Establish a completion contract: test boundaries/acceptance examples agreed once; executed RED/GREEN evidence, real integrated tests/typechecks, Standards and Spec review, resolved important findings, requirement-to-evidence mapping and declared gaps. Frontend tasks retain actual desktop/mobile Playwright evidence. Workers run checks themselves and coordinator checks the integrated result.
6. Adopt a standing delegation policy: decide reversible in-scope details, research factual questions, batch genuine product decisions with recommendations, reuse accepted decisions across skills, and ask only for unresolved material scope/contract changes or irreversible actions. Preserve explicit human Ship and protection gates.
7. Rehearse restoring the legacy bundle in a temporary filesystem fixture and validate manifests, references, metadata and discovery. Document live restoration: finish/pause active work, deactivate conflicting Matt discovery, restore selected legacy bundle and policy on a fresh branch, verify before reactivation. Preserve project changes created under Matt; do not hard-reset the whole repo to the old checkpoint.

## Verification (required)

The commands below are proposed acceptance entry points to be implemented during migration, not existing passing evidence. The preserved old baseline remains available separately.

### Automated checks (blocking)

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | Legacy preservation/restoration | `python3 scripts/verify-preservation-snapshot.py /Users/snow/.agents-archive/2026-10-09-matt-single-route/pre-sync` | Verified bytes, modes, symlinks, deletions and reference/metadata inventory; zero mismatches |
| A2 | Actual route and batch behavior | `python3 -m unittest discover -s tests/matt-workflows -v` | Actual sandbox agent/tool traces prove correct spec linkage, RED/GREEN, integrated checks/review, no legacy route invocation, proper writer/frontier/cleanup, no implicit release |
| A3 | Offline restoration fixture | `python3 scripts/verify-legacy-restore.py /Users/snow/.agents-archive/2026-10-09-matt-single-route` plus an actual Codex catalog rehearsal with the Matt plugin disabled for that invocation | Exact-original manifest-owned resources restore without active duplicate identities or newly missing resources; verify inventories, metadata, and references, disclose inherited 115-pass/five-fail health and reference gaps; keep the reconciled overlay as archival comparison until its known gap is resolved |
| A4 | Patch integrity | `git diff --check origin/main...HEAD && git diff --check && git diff --cached --check` | Exit0 after verifying/recording origin/main identity |

### Eyeball checks (human, evidence pre-captured)

| # | What to look at | How to get there | What good looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | Runtime and example feature | Fresh Codex session, /skills, saved spec/ticket/implementation report | One active route, complete spec/ticket links, no repeated approval for accepted choices, evidence rather than unsupported done claims | Runtime catalog and actual route trace |
| E2 | Restore guide and manifest | Read preserved bundle manifest and restore rehearsal report | Restore selects workflow files/policy only and retains later project work | Hashed archive and restore report |

The migration plan is approved; changes remain bound to its scope and executed verification. Its future verification must not be inferred from the existence of these headings or scripts.

## Primary sources

- [Discovery wrapper](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/grill-with-docs/SKILL.md)
- [Domain documents](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/domain-modeling/SKILL.md)
- [Spec](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/to-spec/SKILL.md)
- [Batch execution](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/implement-spec/SKILL.md)
- [Review](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/code-review/SKILL.md)
- [Wayfinder](https://github.com/mattpocock/skills/blob/b0618bc436ad893b3c5e84e55fba86586d34a404/skills/engineering/wayfinder/SKILL.md)
- [Official discovery and disabling guidance](https://learn.chatgpt.com/docs/build-skills)
