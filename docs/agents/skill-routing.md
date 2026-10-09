# Skill routing and execution authority

Use this document when choosing a development route or deciding whether a previous approval covers the next action. The Matt plugin is the active feature workflow. The historical migration verified version 1.3.1 at `b0618bc436ad893b3c5e84e55fba86586d34a404`. The [runtime receipt](local-runtime-receipt.json) is evidence for its named host and configuration root; use it as current installation proof only when that identity matches the actual runtime. For another host, inspect its native catalog and verified physical roots rather than importing the receipt's discovery or backup claims. [Skill inventory](skill-inventory.json) records the historical host, not current discovery. Check the native version after updates. Keep the plugin pristine. This policy supplies the local authority, worktree, and completion boundaries around it.

## Invocation names

The short names in this policy identify workflows. The historical Codex 0.162 catalog exposed qualified plugin entries; use the same qualified names when present in the current native catalog: use `$mattpocock-skills:retro`, `$mattpocock-skills:to-spec`, `$mattpocock-skills:to-tickets`, `$mattpocock-skills:implement-spec`, and `$mattpocock-skills:implement`. Local Ship remains `$ship`. `/skills` is the Codex CLI selector; a standalone `/retro` slash command is not the verified Codex entry. The release check selected qualified Retro from its actual catalog; bare `$retro` was unavailable. Native plugin files remain pristine.

## Route

For Codex planning/review decisions, coordination, and every subagent dispatch, also read [model-routing.md](model-routing.md). That policy controls role selection, autonomous escalation, concurrency, and the runtime evidence required before completion or release. It adds no invocation, scope, Git ownership, or release authority.

| Situation | Route and output |
| --- | --- |
| Unclear product or domain decisions | `grill-with-docs` for questions, glossary, and relevant ADRs; then `to-spec` for a durable spec. |
| Substantive feature | `to-spec` for requirements, contracts, scope, acceptance examples, and test boundaries; `to-tickets` for vertical slices with blocking edges; `implement-spec` for the whole approved backlog. |
| Large effort with unknown architecture or scope | `wayfinder` to settle the decision map, then the same spec, tickets, and implementation route. |
| Small known work or one ready ticket | `implement` against the stated task, spec, or ticket. |
| Reported failure | Read [diagnosis-outcomes.md](diagnosis-outcomes.md), then use the single public `diagnosing-bugs` entry. |
| Review | Matt `code-review` against a fixed merge-base and the originating spec/tickets. |
| Pull request body | Matt `pr`, using executed before/after evidence and relevant links. |
| Release to `main` | Human explicitly invokes local `ship`; it enforces its own protection and exact-head gates. |
| Process improvement | Human explicitly invokes `retro`; its recommendations are optional until accepted. |

The historical brainstorming, stage, implementation-plan, and autodev routes are archived for restoration, not active alternatives. The commands `grill-with-docs`, `to-spec`, `to-tickets`, `implement-spec`, `wayfinder`, `ship`, and `retro` remain human-invoked where their installed skill metadata requires it; a routing pointer does not synthesize an invocation. An agent can recommend the next exact command and can perform work already authorized by the current request and accepted scope. A user invocation of `implement-spec` covers the whole linked backlog, including ready tickets as the dependency frontier changes; it does not require a new human command per ticket.

Resolve the configuration root from `AGENT_CONFIG_ROOT` when set, otherwise `~/.agents`. Ship has one behavior source at `<configuration-root>/skills/ship/SKILL.md`. Codex binds explicit-only invocation through its `agents/openai.yaml` policy. Claude's human-invoked `~/.claude/skills/ship/SKILL.md` wrapper reads that same source and resolves all relative resources from the canonical skill directory. Discovering the wrapper never grants release authority.

## One acceptance boundary

Present scope, ticket boundaries/dependencies, acceptance examples, and test seams together for one material approval before execution when these have not already been accepted. Reuse accepted decisions across later skills, tickets, and turns. Ask once about genuinely unresolved product scope or contract choices, with a recommendation. Decide reversible in-scope implementation details and factual questions through research; record consequential choices in the spec or handoff. Do not ask again for routine decisions or in-scope review repairs. A material change to accepted behavior, a destructive or irreversible action, missing authority or credentials, and protected-branch release gates remain decision boundaries.

`to-spec` is the requirements source. `to-tickets` points to it and splits delivery; the short [plan template](../../templates/plan-template.md) is optional rationale, not another approval gate. Use [handoff template](../../templates/handoff-template.md) when state must survive a pause. Approval to implement authorizes local scoped commits on ticket and integration branches; it does not invoke `ship`, authorize a release push, or merge `main`. A draft-only PR may be opened by `implement-spec` when the user requested it or the configured tracker closes work through PRs. Such a PR stays draft during execution and does not imply Ship.

## Ticket checkout ownership

The coordinator first inspects repository status, current worktrees, active tasks, and ownership. For an explicitly invoked `implement-spec` run, it may create a new temporary worktree and branch for each ready ticket. Register run, owner, ticket, branch, checkout path, and creation time before granting a worker write authority. Each worker writes only its owned checkout, commits its ticket branch, runs its own focused checks, and returns its commit and evidence. A worker never borrows the root Ship lease or its checkout-bound token. Existing or foreign worktrees stay untouched; ambiguous ownership stops the affected mutation.

Serialize shared Git/ref operations and integration changes across the repository. The integration owner reviews the exact worker commit, integrates it in dependency order, and reruns checks on the resulting integration revision before releasing the next dependent frontier. Follow [worktree ownership](worktree-ownership.md) for the delivered `scripts/matt_git.py` commands and receipts, setting `AGENT_CONFIG_ROOT` to the verified local configuration root when the checkout is elsewhere. If the helper or its ownership records cannot verify the operation, stop Git mutation and report the issue. The existing `skills/ship/scripts/writer_lease.py` remains for the coordinator/Ship checkout; its token is never shared between worker worktrees. At the end, remove only the exact worktrees registered to this run after confirming their identity and state; report every leftover with owner and path.

## Completion evidence

Each ticket reports the acceptance claim, RED/GREEN test or other executed proof, commands and results, commit, and known gap. The coordinator checks the integrated result with real project tests and typechecks, plus the original unminimized failure replay for a bug fix. Frontend changes also require real desktop/mobile Playwright flow evidence saved under `output/playwright/` unless the repository specifies another output path. Run Standards and Spec review on a fixed merge-base; repair important in-scope findings and recheck the exact resulting revision. Mark a requirement done only when implementation and executed evidence both support it. Report unmet requirements and limitations plainly; a passing structural check alone is not behavioral proof.
