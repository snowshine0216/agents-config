# Plan · Trim the always-loaded skill catalog

Status: **applied 21 December 2026** (tiers 1 to 3, budget 13,500, tier 4 deferred 60 days, re-measure about 19 February 2027). Later the same day the owned skills `codebase-analysis`, `quiz-me` and `daily-activity-summary` were removed.

| After apply | Codex | Claude |
|---|---|---|
| Visible shared skills | 49 → 32 | 37 → 29 |
| Description characters | 19,888 → 12,359 (−38%) | 15,652 → 11,606 (−26%) |

- **Steps landed:** step 1 checkout guard #18 + #20; step 2 manifest and check #19; step 3 apply/restore #21 (to `main` via #23); step 4 core line and `codebase-analysis` trigger #22.
- **Backup:** `~/Archive/skill-catalog/2026-12-21T01-59-16-112Z`; undo with `node ~/.agents/scripts/trust-loop/skill-catalog-apply.mjs --restore <that dir>`.
- **Live `--restore` round-trip:** byte-identical; `make catalog` and `make parity` pass.
- **Probes** in `~/Work/agent/skill-trim/probes/live-20261221/SUMMARY.md`: hidden skills are absent in both clients; planning routes to a planning skill; naming `quiz-me` loads it in both; Volcengine reaches the Claude plugin skill.
- **Outside this plan:** Codex picks `codebase-analysis` for feature planning, before and after the trim.

## Problem

Every session pays for the name and description of every automatically visible skill, whether or not the task needs it. Measured on 21 December with `~/Work/agent/skill-trim/measure.mjs` (frontmatter `description` length, manual-only skills excluded):

| Client | Visible shared skills | Description characters |
|---|---|---|
| Codex (reads `~/.agents/skills` directly) | 50 | 20,742 |
| Claude (`~/.claude/skills`, links plus 4 local) | 41 | 17,120, plus plugin skills not counted here |

**Usage over the last 90 days** (Claude: 195 sessions, counting `Skill` calls, slash commands and `SKILL.md` reads; Codex: 132 sessions, counting tool calls that read a `SKILL.md`):
- **24 of the 50** visible shared skills were used at least once.
- **26 were never used.** They hold 11,177 characters, 54% of the catalog.

| Never used in 90 days | Characters |
|---|---|
| Not routed by `using-agent-skills`: `volcengine-cli`, `orchestration`, `xlsx`, `orca-computer-use`, `daily-activity-summary`, `volcengine-feedback`, `codebase-analysis`, `quiz-me`, `receiving-code-review`, `volcengine-troubleshooting`, `clean-code`, `web-design-guidelines`, `architecture-diagram` | 6,013 |
| Routed by the upstream Addy router: `constraint-driven-development`, `security-and-hardening`, `doubt-driven-development`, `interview-me`, `code-simplification`, `deprecation-and-migration`, `browser-testing-with-devtools`, `source-driven-development`, `observability-and-instrumentation`, `frontend-ui-engineering`, `accessibility-engineering`, `api-and-interface-design`, `context-engineering` | 5,164 |

**Duplicates that cost context and add nothing:**
- In Claude, the `volcengine-core` plugin already provides all six `volcengine-*` skills, and `~/.claude/skills` links the `~/.agents` copies as well (2,507 characters twice).
- `context7` and `find-docs` both wrap Context7 (1,515 characters together). `docs/engineering.md` names `find-docs`.
- Codex also shows a system `skill-creator` with a different root from the shared one.

## Constraints

- **Third-party folders stay byte-identical.** `make parity` compares 27 managed skills with `.skill-lock.json`, and the other third-party skills come from upstream (`docs/third-party-skills.md`). So we cannot shorten their descriptions or add `disable-model-invocation`/`agents/openai.yaml` inside them. Only the owned skills can be edited: `codebase-analysis`, `quiz-me` and `daily-activity-summary`.
- **Routed skills must still resolve.** `skill-parity.mjs` fails when the router names a skill with no `SKILL.md` in `~/.agents/skills`. Hiding a skill must therefore leave its folder in place.
- **Installers may regrow the catalog.** Orca installs the `orca-*`/`orchestration` skills and the Volcengine plugin installs `volcengine-*`. A one-time removal can be undone by an update, so the trim needs a check that detects regrowth.
- **The pull on 21 December deleted 35 skills.** Moving `~/.agents` from a commit that still tracked third-party skills (`0d27e4c`) to one that untracks them (`ebd61cb`) deleted their files. They were restored from `~/Archive/agents-pre-1a-20261220/agents-dir.tgz`, plus the upstream Addy clone for `using-agent-skills`; parity is 27/27 and the catalog is identical. Any checkout that crosses that commit will do it again.

## Design: one reviewed manifest, hidden per client

Folders stay in `~/.agents/skills`. Visibility is decided per client by a tracked manifest, so parity, routing and explicit reads keep working.

1. **`docs/agents/skill-catalog.json`** (tracked). One row per skill: `auto` or `hidden` for `codex` and `claude`, a `reason` (`unused-90d`, `duplicate:<other>`, `domain:<project>`), and the evidence date.
2. **`scripts/trust-loop/skill-catalog.mjs`** (new, under 200 lines, pure planning with I/O at the edges):
   - `--check` computes each client's visible description characters from its real discovery roots:
     - Codex: `~/.agents/skills` minus `[[skills.config]] enabled = false` in `~/.codex/config.toml`.
     - Claude: `~/.claude/skills` entries without `disable-model-invocation`.

     It fails when a client is over budget or its visible set differs from the manifest. Regrowth after an installer update shows as drift, and the check names the skill.
   - `--apply` backs up `~/.codex/config.toml` and the affected `~/.claude/skills` links to `~/Archive/`, then makes them match the manifest:
     - Codex: adds or removes `[[skills.config]]` blocks for hidden paths and leaves every other line untouched.
     - Claude: removes or recreates only links that point into `~/.agents/skills`; local folders and links to other sources are left alone.

     The plan is printed first, a second run is a no-op, and `--restore <manifest>` undoes it. This is the same pattern as `entry-links.mjs`.
   - `make parity` runs `--check` after `skill-parity.mjs`.
3. **Explicit use of a hidden skill.** Add one line to the core `AGENTS.md`, about 130 bytes (core 5,208 → about 5,340, budget 6,800): "Hidden skills stay readable at `~/.agents/skills/<name>/SKILL.md` and are used only when the user names them."
4. **Owned descriptions.** Shorten `codebase-analysis` (368 characters) to the trigger sentence only, if it stays visible.
5. **Checkout guard for the deletion incident.**
   - Add `.githooks/post-checkout` and `post-merge`: run `skill-parity.mjs` and, if any `SKILL.md` is missing, print the missing names and the restore command.
   - Document that restore in `docs/third-party-skills.md`.
   - The hooks never write files.

## Proposed visibility (owner confirms)

| Tier | Skills | Codex | Claude | Saves (Codex / Claude) |
|---|---|---|---|---|
| 1 · Duplicates | `volcengine-*` (6) in Claude, covered by the plugin; `context7`, covered by `find-docs`; `skill-creator` in Codex, covered by the system skill | hide `context7`, `skill-creator` | hide `volcengine-*` (6) | 958 / 2,507 |
| 2 · Unused, not routed | `daily-activity-summary`, `quiz-me`, `receiving-code-review`, `clean-code`, `web-design-guidelines`, `architecture-diagram`, `xlsx` | hide | already absent | 2,526 / 0 |
| 3 · Domain | `volcengine-*` (6) in Codex (one use in 90 days); `orchestration`, `orca-computer-use` (no recorded use; Orca may reinstall them, which `--check` reports as drift) | hide | hide `orchestration`, `orca-computer-use` | 4,051 / 1,544 |
| 4 · Unused but routed by Addy (13 skills) | listed above | keep for now | keep for now | 0 now |

**Expected result:**
- **Codex:** 20,742 → about 13,200 characters (−36%).
- **Claude:** 17,120 → about 13,070 (−24%), plus the Volcengine plugin duplicates gone.
- **Proposed budget:** 13,500 characters of visible shared descriptions per client, enforced by `--check`.
- **Tier 4** gets re-measured after 60 more days of usage. Hiding those 13 skills would save another 5,164 characters, but it changes what the router can hand off automatically, so it needs its own decision.

## Steps (each a separate commit, red first)

1. **Checkout guard (step 5).**
   - Test: a fixture repository whose checkout removes a tracked `SKILL.md` triggers the warning.
   - Ship this first; it protects everything after it.
2. **Manifest and `--check`.**
   - Fixture homes cover: over budget; drift from an installer-added skill; a hidden skill still on disk; Claude local folders ignored; Codex `config.toml` with unrelated sections preserved.
   - The live `--check` should then fail at today's 20,742.
3. **`--apply` / `--restore`.**
   - Tests cover: idempotent; backup written before any change; foreign links untouched; restore returns byte-identical `config.toml` and links.
4. **Core `AGENTS.md` line and the shortened `codebase-analysis`.** `context-budget.test.mjs` must still pass.
5. **Apply live, with backups.**
   - Run `make parity` (parity and catalog both green) and `make test`.
6. **Probes, one fresh session per client, recorded under `~/Work/agent/skill-trim/probes/`:**
   - Hidden skills are absent from the catalog.
   - "Plan a new feature" still selects `spec-driven-development` and `planning-and-task-breakdown`.
   - "Use the quiz-me skill" reads `~/.agents/skills/quiz-me/SKILL.md`.
   - A Volcengine question in Claude still reaches the plugin skill.

## Acceptance (binary)

- Yes if `skill-catalog.mjs --check` reports each client at or under 13,500 characters and no drift.
- Yes if `make parity` shows 27/27 managed skills unchanged and no missing routed skill.
- Yes if a fresh Claude and a fresh Codex session each omit every hidden skill from the catalog and still route "plan a new feature" to the planning skills.
- Yes if naming a hidden skill explicitly loads its file in both clients.
- Yes if `--restore` returns `~/.codex/config.toml` and `~/.claude/skills` byte-identical to the backup.
- Yes if a checkout that deletes a tracked `SKILL.md` prints the warning, and the hook writes nothing.

## Owner decisions

1. Approve tiers 1 to 3 as listed. In particular:
   - hiding `context7` in favour of `find-docs`;
   - hiding `orchestration`/`orca-computer-use`, which Orca sessions might want.
2. Approve the 13,500-character budget.
3. Defer tier 4 (13 routed Addy skills) to a re-measurement in 60 days: yes or no.
