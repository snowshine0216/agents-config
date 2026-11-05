# agents-config

Personal reusable agent skills and workflow templates.

## Agent tools

Use installed skills and agent tools as appropriate for the task. No single plugin, workflow, model, or Git helper is required by this configuration.

Set up Codex through its native plugin marketplace:

```bash
codex plugin marketplace add mattpocock/skills
codex plugin add mattpocock-skills@mattpocock
```

Set up Claude from Matt's marketplace; the official Claude catalog served version 1.2.0 during migration and lacked three promoted skills in verified 1.3.1:

```bash
claude plugin marketplace add mattpocock/skills
claude plugin install mattpocock-skills@mattpocock
claude plugin list
```

Verify the installed identity and version after either setup. Keep the plugin cache pristine. For a manual Claude update, run `claude plugin update mattpocock-skills@mattpocock` and verify the resulting version. Custom marketplaces have auto-update off by default; if desired, enable it in `/plugin` → Marketplaces → `mattpocock` → Enable auto-update. This setup does not claim that auto-update is enabled. See [Claude's plugin guide](https://code.claude.com/docs/en/discover-plugins) for the current controls.

Install and invoke skills through each client’s native tooling. Choose workflows based on the task and the user's request.

The [legacy restore guide](docs/agents/restore-legacy.md) preserves historical rollback notes. Its migration and restore utilities have been retired; no automated rollback commands are available here.

Codex also disables 31 retired legacy `SKILL.md` paths by exact path in its user configuration; [skill inventory](docs/agents/skill-inventory.json) records them for selective restoration. The limits of historical recovery evidence are recorded in the restore guide.

## Layout

- `skills/` — installed and locally maintained agent skills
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
