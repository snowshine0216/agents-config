# Step 10: Version bump (semver vX.Y.Z)

## Staged workflow

Run this step in the staged pre-evidence route. Apply a bump only when the active packet names it and every version or lockfile target is an approved owned path. An unowned ordinary-release bump is skipped. If the milestone requires a bump but its paths are unowned, stop for an approved ownership amendment; do not mutate first and repair the packet later. Ordinary non-stage shipping follows the choices below.

## Find the VERSION source

In priority order:

1. `VERSION` file in repo root (plain `X.Y.Z` or `vX.Y.Z`)
2. `package.json` `"version"` field
3. `Cargo.toml` `version` line
4. `pyproject.toml` `version` line
5. `setup.py` `version=` arg
6. `*.gemspec` `spec.version =`

If none exists, prompt:

```
AskUserQuestion:
"No VERSION file or package manifest version found. Create one?"
- A) Create VERSION file starting at v0.1.0 (recommended)
- B) Skip versioning for this ship
```

If A → write `VERSION` file with `0.1.0`, continue with that as CURRENT.
If B → set `NEW_VERSION=""` and skip CHANGELOG header rewriting in step 11.

## Read CURRENT_VERSION

Parse the version string. Normalize to `X.Y.Z`.

If already bumped vs the integration target (compare `git show "origin/${INTEGRATION_TARGET}:VERSION"` against current), set `ALREADY_BUMPED=true` and skip the bump but use the existing `NEW_VERSION`.

## Pick the bump level

See [references/version-bump-rules.md](../references/version-bump-rules.md) for the mapping.

Quick decision:

| Diff content | Bump |
|--------------|------|
| Docs only, README/CHANGELOG only, comment changes only | **PATCH** (X.Y.Z+1) |
| Bug fix, refactor, internal cleanup, dependency patch bump | **PATCH** |
| New feature, new endpoint, new flag, new public API | **MINOR** (X.Y+1.0) — **ASK** |
| Breaking change, removed API, changed default behavior, dependency major bump | **MAJOR** (X+1.0.0) — **ASK** |

Auto-pick PATCH silently. For MINOR/MAJOR, use AskUserQuestion:

```
AskUserQuestion:
"This diff suggests a MINOR bump (new feature: <one-line>). Confirm?"
- A) MINOR: vX.Y+1.0 (recommended)
- B) PATCH: vX.Y.Z+1 (treat as internal change)
- C) MAJOR: vX+1.0.0 (this breaks consumers)
```

## Apply the bump

Update the source file(s) found above:

- `VERSION` → write new string
- `package.json` → use `npm version <new> --no-git-tag-version` (or jq if no npm)
- `Cargo.toml` → use `cargo set-version` if available, else sed
- `pyproject.toml` → sed the `version =` line
- `setup.py` → sed the `version=` arg
- `*.gemspec` → sed the `spec.version =` line

After write, run any project-specific lockfile update (e.g. `npm install --package-lock-only`) to keep lockfile in sync.

Set `NEW_VERSION` in workflow state for steps 11 and 15.

Continue to [11-changelog.md](11-changelog.md).
