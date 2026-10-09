# Task 2 draft report

Status: Drafted policy and documentation in `/tmp/matt-policy-implementation` only. The shared repository, runtime globals, index, branches, and plugin cache were read-only during this task. Parent can review and apply the mirror under its retained writer lease.

## Changed paths

Repo mirror (`repo/`, relative to `/Users/snow/.agents`):

- `AGENTS.md`
- `README.md`
- `docs/agents/skill-routing.md`
- `docs/agents/diagnosis-outcomes.md`
- `docs/agents/diagnosis/causal-attribution.md` — exact copy of current diagnosis reference
- `docs/agents/diagnosis/repair-reconciliation.md` — exact copy of current diagnosis reference
- `docs/agents/restore-legacy.md`
- `templates/plan-template.md`
- `templates/handoff-template.md`
- `skills/ship/SKILL.md`
- `skills/ship/agents/openai.yaml` — exact copy of canonical explicit-invocation metadata
- `skills/ship/references/pr-body-template.md`
- `skills/ship/references/writer-lease.md`
- `skills/ship/workflow/07-plan-completion.md`
- `skills/ship/workflow/08-pre-landing-review.md`
- `skills/ship/workflow/09-adversarial-review.md`
- `skills/ship/workflow/15-create-pr.md` — additional narrow edit required because this step duplicated the old PR-body and deferral instructions
- `skills/ship/scripts/writer_lease.py` — docstring only

Runtime mirror (`runtime/`, names map to user globals):

- `codex-AGENTS.md` → `~/.codex/AGENTS.md`
- `claude-AGENTS.md` → `~/.claude/AGENTS.md`
- `claude-CLAUDE.md` → `~/.claude/CLAUDE.md`
- `claude-PLAYBOOK.md` → `~/.claude/PLAYBOOK.md`
- `claude-ship/SKILL.md` → proposed `~/.claude/skills/ship/SKILL.md` explicit-only wrapper

The four live runtime Markdown files matched their private `runtime-before` archive backups byte-for-byte before drafting. No runtime JSON/TOML or credential configuration was printed or changed.

## Structural validation

`python3 /tmp/matt-policy-implementation/validate.py` passed 65/65 checks at the original drafting point; full current output is `check.log`. Checks cover expected paths, Ship frontmatter, route length (35 lines, below 180), local reference resolution against mirror or final repo, exact diagnosis-reference copies, writer helper docstring-only change and Python parse, unchanged engineering/frontend/Context7 sections, unchanged Claude account and coding sections, preserved personal SOP/career sections, and targeted stale-route/release-guard assertions. The original 21 draft files had a final newline and no trailing whitespace.

## Self-review

- The combined approval boundary, whole-backlog `implement-spec` invocation, routine in-scope decisions, owned temporary worker worktrees, serialized shared Git/ref operations, integration checks, and explicit human Ship are stated in one route document.
- Ship step 7 now ties each requirement to implementation and executed proof; unresolved accepted requirements block release. Steps 8–9 preserve a fixed review point and repair important reproducible findings without repeated approval. Step 15 delegates the PR body to Matt `pr` while retaining existing exact-head/main-only/protection rules.
- The standalone lease reference retains its executable command sequence and guard semantics. The Python helper executable body is unchanged. Worker checkouts are directed to the separately delivered `scripts/matt_git.py`, never the Ship token.
- Corrected a malformed personal routing-table row found during self-review. No active autodev/stage/brainstorming route remains in the drafted runtime files.

## Limits and parent follow-up

These structural checks do not prove live agent behavior. Parent should supply and inspect actual Codex/Claude route traces, integrated ticket/lease traces, runtime discovery inventory, the final archive manifest, and live skill validation after applying. The `scripts/matt_git.py` helper is a separate deliverable and is only referenced here. No commit, push, PR, release, or actual runtime mutation was performed by this subtask.

## Review follow-up

Addressed the two P1 findings in `/tmp/matt-policy-review.md`: review-only routing in Ship now selects Matt `code-review` with a fixed merge-base and originating spec/tickets, and Claude's AFK shortcut is limited to routine reversible choices within accepted scope. Material behavior, contract, test-boundary, authority, and release decisions still require a human decision.

Addressed the P2 example in `workflow/15-create-pr.md`: an agent must write and inspect the exact reviewed body in a real UTF-8 file, then use GitHub `--body-file` or GitLab `--description-file` for both creation and updates. There is no quoted heredoc containing `$BODY` or shell substitution of body content. `gh pr create/edit --help` confirmed `--body-file`; official GitLab CLI documentation surfaced through Context7 confirmed `--description-file` for [create](https://gitlab.com/gitlab-org/cli/-/blob/main/docs/source/mr/create.md) and [update](https://gitlab.com/gitlab-org/cli/-/blob/main/docs/source/mr/update.md). `glab` was not installed locally, so no local command execution was claimed.

The routing document and README now identify 1.3.1 at `b0618bc` as the version verified during migration and direct readers to the runtime inventory/native CLI for the current installed version after updates.

Reran `python3 /tmp/matt-policy-implementation/validate.py`: **65/65** structural checks passed, recorded in `check.log`. Six focused semantic assertions passed for review routing, AFK scope, historical version wording, four body-file uses, absence of literal-body substitution, and the explicit file-writing/inspection instruction. These remain static checks, not live agent or PR behavior tests.

## Create-body fail-closed follow-up

Updated only the standalone GitHub and GitLab **create** snippets in `skills/ship/workflow/15-create-pr.md` to require `test -r "$PR_BODY_FILE" && test -s "$PR_BODY_FILE" || exit 1` before the existing create command. Body generation still requires an exact reviewed UTF-8 file; commands retain their source repo, title, `main` target, and body-file flags. The update snippets already begin with `set -euo pipefail` and were left unchanged.

Executed `/tmp/matt-policy-implementation/test_create_body_guard.py`, which extracts both Markdown create snippets and runs them with fake `gh`/`glab` binaries that record invocations. All 10 cases passed: for each CLI, unset, nonexistent, empty, and unreadable files caused zero invocations; a populated reviewed file caused exactly one invocation with source repository, `main` target, and file path present. See `body-guard.log`. The test ran as UID 501, so the unreadable (`chmod 000`) case exercised the intended permission check. Reran the structural validator: **65/65** checks passed in `check.log`.

## Codex/Claude Ship binding follow-up

The Codex system skill validator rejected `disable-model-invocation` in canonical Ship frontmatter. Removed only that unsupported field from `repo/skills/ship/SKILL.md`; copied its existing `agents/openai.yaml` unchanged into the mirror, where `policy.allow_implicit_invocation: false` remains the Codex explicit-only binding. Added `runtime/claude-ship/SKILL.md`, a human-invoked `ship` entry that reads `/Users/snow/.agents/skills/ship/SKILL.md` and resolves every workflow, reference, script, and metadata path from that canonical directory. It adds no release behavior or authority. README and routing docs describe the bindings.

Executed the exact official Codex validation command:

```bash
uv run --no-project --with PyYAML python /Users/snow/.codex/skills/.system/skill-creator/scripts/quick_validate.py /tmp/matt-policy-implementation/repo/skills/ship
```

Result: `Skill is valid!`. Separately parsed Claude wrapper frontmatter and mirrored Codex metadata with `yaml.safe_load`: `name: ship`, Claude `disable-model-invocation: true`, Codex `allow_implicit_invocation: false`, and the absolute canonical source path all passed. The focused structural validator now passes **69/69** (`check.log`); all 23 draft files have final newlines and no trailing whitespace. Because the parent moved the original diagnosing references into the archive and applied the writer docstring while this mirror was being drafted, the validator now compares those unchanged originals against the preserved archive copies. No shared or runtime writes were made by this follow-up.

## Observed Claude marketplace and worktree-policy follow-up

The coordinator observed that Claude's official catalog installed `mattpocock-skills` 1.2.0 and lacked three skills present in verified 1.3.1. It disabled that copy and installed 1.3.1 from Matt's direct marketplace. Updated mirrored README setup to use `claude plugin marketplace add mattpocock/skills` and `claude plugin install mattpocock-skills@mattpocock`; README and restore guidance now use manual `claude plugin update mattpocock-skills@mattpocock`. They state that custom-marketplace auto-update is **off by default** and show the optional `/plugin` → Marketplaces → `mattpocock` → Enable auto-update UI path, without claiming it is enabled. This matches [Claude's official plugin guide](https://code.claude.com/docs/en/discover-plugins), which documents marketplace defaults, the UI control, and the `<plugin>@<marketplace>` update command.

Updated the route's ticket-checkout paragraph to link the delivered `docs/agents/worktree-ownership.md` for `scripts/matt_git.py` commands and receipts; README also links it. Removed the stale “separately delivered” phrase. These are mirrored documentation edits only; no live plugin or runtime state was changed by this subtask.

Reran structural validation with added direct-marketplace and ownership-link checks: **75/75** in `check.log`. All 23 mirror files passed final-newline and trailing-whitespace checks. Canonical Ship again passed the official Codex `quick_validate.py` command (`Skill is valid!`).

## Legacy path disables and configuration-branch follow-up

The coordinator added 31 exact legacy `SKILL.md` path-disable entries in `~/.codex/config.toml`, recorded in `docs/agents/skill-inventory.json` under `codexDisabledLegacyPaths`. The mirrored restore guide now instructs a deliberate restore to re-enable or remove **only** selected disabled paths after restoring and validating their packages, preserving unrelated configuration and installed-plugin registry entries. The README notes that `/Users/snow/.agents` must stay on the migration branch until integration; synchronize new `origin/main` work by fetch and merge into the active branch. The native Matt plugin installation is independent of this configuration checkout, while local policy and skill discovery follow its branch contents.

The restore guide lists runnable fixture commands. `python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v` passed **32/32** in `/tmp/matt-policy-implementation/verification-fixture`, a disposable copy of the tests and their script dependencies (`unittest-fixture.log`). `node --test tests/diagnosis/evals/test/*.test.mjs` passed **3/3** from the live checkout (`diagnosis-fixture.log`); inspection showed it reads the repository's historical commit and writes only to an OS temporary directory. These historical diagnosis tests do not prove active Matt route selection. The first incomplete disposable copy lacked script dependencies and Git history; it was corrected for the Python run, while the historical Node test used its required read-only Git context.

Reran mirror structural checks: **80/80** in `check.log`, including inventory count, selective restore wording, branch dependency, and exact fixture commands. All 23 draft files passed whitespace and final-newline checks. No shared configuration, repository, index, branch, or installed registry writes were made by this subtask.
