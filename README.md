# agents-config

Personal reusable agent skills and workflow templates.

## Agent tools

The engineering workflow is [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (adopted 2026-11-14; it replaces the Matt single route recorded in `PROGRESS.md`). The global `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md` describe the lifecycle. Its skills are installed globally with the `skills` CLI and tracked in `.skill-lock.json`:

```bash
npx skills add addyosmani/agent-skills -g    # install
npx skills update -g -y <skill>...           # refresh named skills only
```

`npx skills` copies only `skills/<name>/`, but the skills link to `../../references/*.md` ([agent-skills#361](https://github.com/addyosmani/agent-skills/issues/361)). Keep an upstream copy in `references/`; `~/.claude/references` symlinks to it so the paths also resolve through `~/.claude/skills`. Refresh it from a clone with `cp -R <clone>/references/. ~/.agents/references/`. The personas (`code-reviewer`, `security-auditor`, `test-engineer`, `web-performance-auditor`) live in `~/.claude/agents/`. The `/spec`, `/plan`, and `/build` slash commands are not installed; ask for the skill by name instead.

Validate the installed set with upstream's linters: copy the installed skills, `references/`, and personas into a scratch tree beside upstream's `scripts/` and `docs/`, then run `node scripts/validate-skills.js` and `node scripts/validate-reference-links.js`.

Install and invoke skills through each client’s native tooling.

The [legacy restore guide](docs/agents/restore-legacy.md) preserves historical rollback notes. Its migration and restore utilities have been retired; no automated rollback commands are available here.

Codex also disables 31 retired legacy `SKILL.md` paths by exact path in its user configuration; [skill inventory](docs/agents/skill-inventory.json) records them for selective restoration. The limits of historical recovery evidence are recorded in the restore guide.

## Layout

- `skills/` — installed and locally maintained agent skills
- `references/` — agent-skills shared checklists (upstream copy; see above)
- `templates/` — shared plan and handoff templates
- `.skill-lock.json` — package-manager lockfile for installed skills

This repository intentionally excludes local environment files and operating-system metadata.
The large nested `skills/gstack.bak/` checkout is also excluded; it retains its own Git history.

## GitHub remotes

`origin` is the private personal repo `snowshine0216/agents-config`.
The default `gh` login and macOS git credential store on this machine are the
work account (`xuyin_mstr`). Using those against `origin` returns
`Repository not found` for this private repo.

Always push and fetch `origin` with `SELF_GITHUB_PERSONAL_ACCESS_TOKEN`
(snowshine0216). That variable is exported from `~/.zshrc`. Do not export it
as a global `GH_TOKEN` — that would override work-account `gh`.

This checkout is configured so plain `git push origin` / `git fetch origin`
already use that token:

- `scripts/git-credential-self-github` — credential helper (reads the env var, never stores the token)
- `.gitconfig` — repo-local helpers, included from `~/.gitconfig` via `includeIf "gitdir:~/.agents/"`

For `gh` against this repo:

```bash
GH_TOKEN="$SELF_GITHUB_PERSONAL_ACCESS_TOKEN" gh repo view
GH_TOKEN="$SELF_GITHUB_PERSONAL_ACCESS_TOKEN" gh pr list
```

After a fresh clone, re-apply the helper:

```bash
git config --local include.path .gitconfig
```
