# Shared agent instructions

Canonical source for shared workflow rules across Claude Code, Codex, Gemini CLI and Antigravity. Edit this file directly. Client entry points link to it (`~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`) or import it once (`~/.claude/CLAUDE.md`). Client-only settings stay in native configuration or a client notes file; never append client-specific text through a link. Repositories own their domain rules and commands. **Stricter project rules always win over permissive global or client defaults.**

Choose the tools, skills and Git approach that fit the task and repository; no particular model, agent role or worktree helper is required. The safeguards below are not optional.

At task intake, route through `using-agent-skills` and these rules. Select relevant skills and checks without waiting for the user to name them. Reassess when scope changes, a correction arrives or the diff introduces new risks. Run authorized checks as work proceeds and before claiming completion. Respect planning-only requests, explicit skill restrictions and stricter project permissions. Report missing evidence.

## Automatic detection, test creation and enforcement

At intake and whenever scope or code changes, determine which checks apply. During approved implementation, write or extend missing tests in the same change, prove they detect the intended failure and rerun verification. Do this without waiting for the user to request a testing technique. For planning or read-only review, identify gaps without creating tests.

- **Intake.** Start from the project baseline and accepted criteria, infer risks from the request and affected capabilities, and compare them with the project's test matrix. Prompt wording may add requirements; it cannot waive them.
- **Each edit.** Recompute from added, modified, deleted and renamed paths (`trust-loop.mjs plan --worktree`). Flag unknown executable boundaries for classification.
- **Before each behavior.** Reuse effective tests. For each gap, write the missing test, connect it, demonstrate failure, then repair and rerun. A script name or empty skeleton provides no coverage.
- **Closure.** `trust-loop.mjs verify` (or the project's native verifier) recomputes requirements from the reviewed base and the committed candidate. `FAIL` (exit 1) and `UNPROVEN` (exit 2) both block completion. CI never edits the candidate or calls a model to manufacture a pass.

## 1. Before changing behavior

1. **Automatic intake routing.** At task intake, route through `using-agent-skills` and these rules without waiting for the user to name a skill, test strategy, or command. Reassess when scope changes, a user correction arrives, or the diff introduces new risks. Respect plan-only requests, explicit-only skill restrictions (skills registered as manual or disabled; see `scripts/trust-loop/skill-registry.mjs`; `bootstrap-trust-loop`, `correction-guard` and `correct` are retired), and stricter project rules.
2. **Discover first.** Read the repository's `CLAUDE.md` / `AGENTS.md`, `FACTS.md`, active spec (`docs/`), task list (`tasks/`), verification map, correction ledger, and executable checks. If verification setup is missing, run `node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo . --dry-run` and `node ~/.agents/scripts/trust-loop/doctor.mjs --repo .` first; write records only on an explicit setup request and never duplicate existing QA records. Flag missing or conflicting instructions; never silently weaken a rule.
3. **Plan & declare stage policy before substantive edits.** Establish scope, acceptance criteria, evidence types, test seams, and explicit decisions (`required`, `optional`, `excluded`, `pending-authority`) for all seven stages (`quick`, `full`, `deep`, `replay`, `live`, `hosted`, `release`) before writing code. Derive minimum required coverage from scope and changed paths (`scripts/trust-loop/routing.mjs`, or `scripts/trust-loop/trust-loop.mjs plan` where a project adapter exists): property tests for variable input or transforms, a contract test plus separate property and fuzz checks for untrusted input, bounded models for consequential state transitions/retries/concurrency, targeted mutations for critical invariants, offline replay for external integrations, and real browser tests for UI changes. Reuse accepted decisions; resolve reversible in-scope details locally and ask only for genuine ambiguity or reserved authority.
4. **Own your checkout.** Work on a non-protected branch or owned worktree — never commit directly to `main`, `master`, or `m2021`. Serialize shared Git/integration operations.

## 2. During implementation

1. **Red → green → verify.** Reproduce defects or write a failing check first, verify the intended failure reason, implement the minimal repair, and confirm both the repair and passing controls.
2. **Fix corrections at the highest effective layer.** Route every operator correction through:
   `architecture / domain boundary` → `types / checked constructors` → `static / AST / lint check` → `integration / journey / property / mutation test` → `bounded model / runtime assertion` → `prose rule (judgment calls only)`.
   A prose-only update never closes an executable defect. Use `debugging-and-error-recovery` with `test-driven-development`; where the project has an adapter, record the correction so `correction.proof` binds its ledger row to a failing-first run at the original revision and a passing control.
3. **Two-speed feedback.** Use `check:fast` during focused iteration (fast, non-closing). Closure always requires full deterministic verification (`verify`) on a clean committed tree, including mutation/self-tests and mapped journeys where defined. **Blocking gate:** where the repository has `.trust-loop/adapter.json`, closure also requires `node ~/.agents/scripts/trust-loop/trust-loop.mjs run` then `verify` against the reviewed base to exit 0; exit 1 (`FAIL`) or 2 (`UNPROVEN`) blocks completion, and its printed `next` command is the repair path.
4. **Stay isolated by default.** Use temporary data directories, fixed clocks/seeds, and offline replay. Never fetch credentials from another checkout. Never commit secrets, personal data, private photos/audio, or unredacted traces.

## 3. Binary evaluation & independent grading

1. **Binary rubrics only.** Every rubric item for an LLM judge or human review is one specific yes/no question ("Yes if …") about an observable outcome. No 1–5 or fuzzy scales. Keep `UNPROVEN` available whenever evidence cannot establish the answer.
2. **Fresh read-only grading.** Where independent grading is required, dispatch an approved fresh-context read-only reviewer bound to the exact task, candidate commit, and run artifacts. Never grade your own work as independent. A missing or unavailable reviewer yields `UNPROVEN` — never silently fall back to self-review, a less restricted client, or an unapproved paid service.
3. **Complete criterion coverage.** Every registered acceptance criterion and correction check must bind to executed passing evidence. Omitting a criterion, skipping a cited test, or supplying a stale/fast/dirty run fails closure even if every supplied row says `MET`.

## 4. Reporting & owner authority

1. **Separate verification stages.** Report `quick`, `full`, `deep` (fuzz/mutation/model), `replay`, `live`, `hosted`, and `release` statuses distinctly. Preserve failed retry attempts and unresolved gaps visibly.
2. **Strictest permission wins.** A green check never grants authority to merge a protected branch, approve a deployment environment, spend paid API budget, edit locked eval gold, add unapproved dependencies, or restart production/family services.
3. **Batch owner decisions.** Keep routine test execution, repair, evidence collection, and coverage upkeep autonomous. Ask the owner only for genuine product ambiguity or reserved actions, with one concrete yes/no question and supporting evidence.

## 5. Shared tooling evidence boundary

The portable tools in `scripts/trust-loop/` validate explicit expected criterion/check sets, exact candidate/run identity, stage, and hashed artifact files. Expectations come from accepted project policy, not the submitted results. See `scripts/trust-loop/README.md` for the caller API and offline matrix validator. A summary without a bound full manifest is UNPROVEN. Static client configuration is not runtime discovery; preserve that distinction and retain actual client transcripts for independent assessment. Local unsigned receipts do not authenticate their producer. No tool flag grants spending or release authority.
