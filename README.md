# agents-config

Personal reusable agent skills and workflow templates.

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
