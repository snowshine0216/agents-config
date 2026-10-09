# agents-config

Personal reusable agent skills and workflow templates.

## Active engineering route

Matt Pocock's pristine `mattpocock-skills` plugin is the active workflow. The migration verified version 1.3.1, source commit `b0618bc436ad893b3c5e84e55fba86586d34a404`, with 27 promoted skill identities; check the runtime inventory or native CLI for the current installed version after updates. See [skill routing](docs/agents/skill-routing.md) for authority, checkout ownership, evidence, and release boundaries. The final source and runtime manifest is maintained with this migration's archive.

Until this configuration migration is integrated, keep `/Users/snow/.agents` on its migration branch so the active local routing files remain present. To incorporate new `origin/main` changes, fetch and merge them into that active branch. The native Matt plugin is installed from its marketplace independently of this configuration checkout; branch state still controls this repository's local policies and skill discovery.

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

Plugin skill names are qualified in the current Codex runtime. Invoke `$mattpocock-skills:retro`, `$mattpocock-skills:to-spec`, `$mattpocock-skills:to-tickets`, or `$mattpocock-skills:implement-spec`. For small work use `$mattpocock-skills:implement`; local release remains `$ship`. The short names below describe the workflow. Codex CLI also provides `/skills`; look for Retro under the Matt plugin. A fresh Codex 0.162 session selected the qualified Retro command successfully, while bare `$retro` was unavailable. Restart Codex if newly installed skills have not appeared.

For a normal feature, use `grill-with-docs` when domain choices need discussion, then `to-spec`, `to-tickets`, and one `implement-spec` invocation for the approved backlog. For small known work, use `implement`. For a large uncertain effort, use `wayfinder` first. For a reported failure, read [diagnosis outcomes](docs/agents/diagnosis-outcomes.md) before the single `diagnosing-bugs` route. Accepted scope, tickets, and test boundaries are approved together once; routine reversible implementation proceeds within that scope. Ticket worktree commands and receipts are in [worktree ownership](docs/agents/worktree-ownership.md).

`ship` is an explicit human release command for eligible changes to `main`; an explicit PR-only request stops after the request is created or updated. Codex uses canonical Ship's `agents/openai.yaml` with `allow_implicit_invocation: false`. Claude's small `~/.claude/skills/ship/SKILL.md` entry points to that same canonical skill and is human-invoked. Matt `pr` writes the body. `retro` is an optional human-invoked process review. The [legacy restore guide](docs/agents/restore-legacy.md) explains recovery from the offline archive without resetting later work.

Codex also disables 31 retired legacy `SKILL.md` paths by exact path in its user configuration; [skill inventory](docs/agents/skill-inventory.json) records them for selective restoration. Fixture commands and the limits of historical diagnosis checks are in the restore guide.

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
