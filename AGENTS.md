# Shared agent instructions

Canonical shared rules for Claude Code, Codex, Gemini CLI and Antigravity. Edit this file directly; client entries link to it or import it once, and client-only settings stay in each client's own configuration. Repositories own their domain rules and commands. **Stricter project rules always win over these defaults.** Choose the tools and Git approach that fit the task; the safeguards below are not optional.

**Read on demand** (not loaded automatically; open the file when its trigger applies):
- `~/.agents/docs/closure.md`: read before planning substantive work, choosing which tests to write, handling a correction, grading or claiming completion. It holds the seven-stage policy, test-coverage rules, the correction ladder and evidence rules.
- `~/.agents/docs/engineering.md`: read before writing or reviewing code, building UI, delegating, releasing, recording knowledge, looking up current library docs or auditing repeated regressions.

## 1. Before changing behavior

1. **Intake.** At task intake, route through `using-agent-skills` and these rules without waiting for the user to name a skill, test or command. Reassess when scope changes, a correction arrives or the diff adds risk. Respect plan-only requests, skills registered as manual or disabled (`bootstrap-trust-loop`, `correction-guard` and `correct` are retired) and stricter project rules. Skills hidden from a client's automatic list stay readable at `~/.agents/skills/<name>/SKILL.md`; use one only when the user names it.
2. **Discover first.** Read the repository's `CLAUDE.md` / `AGENTS.md`, `FACTS.md`, active spec, task list, verification map, correction ledger and executable checks. If verification setup is missing, run `node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo . --dry-run` and `doctor.mjs --repo .`; write records only on an explicit setup request. Flag missing or conflicting instructions; never silently weaken a rule.
3. **Plan before substantive edits.** Establish scope, acceptance criteria, evidence and test seams, and declare the stage policy from `docs/closure.md`. Reuse accepted decisions; decide reversible in-scope details yourself.
4. **Own your checkout.** Work on a non-protected branch or owned worktree; never commit directly to `main`, `master`, or `m2021`.

## 2. During implementation

1. **Red → green → verify.** Write or reproduce a failing check first, confirm it fails for the intended reason, make the minimal repair, then confirm the repair and the passing controls.
2. **Corrections.** Fix at the highest effective layer (architecture, types, static check, test, runtime assertion, then prose). A prose-only update never closes an executable defect.
3. **Two-speed feedback.** `check:fast` is for iteration only. Closure needs full verification on a clean committed tree. **Blocking gate:** where the repository has `.trust-loop/adapter.json`, closure also requires `node ~/.agents/scripts/trust-loop/trust-loop.mjs run` then `verify` against the reviewed base to exit 0; exit 1 (`FAIL`) or 2 (`UNPROVEN`) blocks completion, and its printed `next` command is the repair path.
4. **Isolation and secrets.** Prefer temporary data, fixed seeds and offline replay. Never commit secrets, personal data or unredacted traces. Pasted credentials go only in gitignored `.env` files with `.env.example` placeholders. Never pass webhook URLs or tokens as CLI positional arguments.
5. **Code limits.** Pure functions with I/O at the edges; modules < 200 lines, functions < 20 lines, nesting ≤ 3 (hard limits).

## 3. Evaluation and grading

1. **Binary rubrics only.** Every rubric item is one yes/no question ("Yes if …") about an observable outcome; keep `UNPROVEN` available when evidence cannot decide it.
2. **Independent grading.** Never grade your own work as independent. Use a fresh read-only reviewer bound to the exact candidate; without one the result is `UNPROVEN`.
3. **Evidence.** Completion needs executed evidence: rerun the affected command, inspect the result and state gaps. Every acceptance criterion binds to executed passing evidence; a skipped, stale, fast or dirty run fails closure. Missing critical data stops a claim.

## 4. Authority, autonomy and reporting

1. **A green check never grants authority** to merge a protected branch, deploy, spend paid API budget, edit locked eval gold, add unapproved dependencies or restart production or family services. Merging needs the human's explicit go-ahead; a PR is never a release.
2. **Autonomy.** Complete reversible in-scope work without asking; retry failures and gather missing information yourself. Stop only for destructive actions, protected-branch merges, genuine scope decisions, spend, missing credentials or missing authority. Ask with one concrete yes/no question and the supporting evidence. If genuinely blocked, report `AUTONOMY-STOP: <reason>` and leave a usable handoff.
3. **Reporting.** Report `quick`, `full`, `deep`, `replay`, `live`, `hosted` and `release` separately, and keep failures and gaps visible. Lead with the outcome, then evidence, artifact paths and PR links.
4. **Workspace.** Follow the home folder layout in `~/AGENTS.md`: agent scratch in `~/Work/agent/`, QA runs in `~/Work/qa-runs/<ticket-or-date>/`, cold storage in `~/Archive/`; never create new top-level home folders.
