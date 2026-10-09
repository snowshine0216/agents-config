# Step 11: CHANGELOG (auto-generate)

## Staged workflow

Run this step in the staged pre-evidence route. Create or edit a changelog only when the active packet requires it and the changelog is an approved owned path. An unowned ordinary-release changelog mutation is skipped. If the milestone requires it but ownership is absent, stop for an approved ownership amendment. Ordinary non-stage shipping continues with the behavior below.

## Locate the CHANGELOG

```bash
ls CHANGELOG.md CHANGELOG.rst HISTORY.md 2>/dev/null
```

If none exists and `NEW_VERSION` is set, create `CHANGELOG.md` with this header:

```markdown
# Changelog

All notable changes documented here. Format: [Keep a Changelog](https://keepachangelog.com/).
```

If `NEW_VERSION` is empty (user opted out in step 10), skip this step.

## Read the diff for content

Use `git log "origin/$INTEGRATION_TARGET"..HEAD --pretty='%s%n%b'` to read commit messages. Use `git diff "origin/$INTEGRATION_TARGET"...HEAD --stat` for the file summary.

## Categorize into sections

Group changes:

- **Added** — new features, new endpoints, new flags
- **Changed** — modifications to existing behavior
- **Fixed** — bug fixes
- **Removed** — removed features, deleted endpoints
- **Deprecated** — still works but scheduled for removal
- **Security** — vulnerability fixes
- **Docs** — documentation only (only include if it's the primary change)

Each entry should be a one-line user-facing summary. Skip internal refactors unless they change behavior. Skip dependency bumps unless they fix a CVE or change behavior.

## Insert the new section

Top of the file, below the header. Format:

```markdown
## v<NEW_VERSION> — <YYYY-MM-DD>

### Added
- <bullet>

### Changed
- <bullet>

### Fixed
- <bullet>
```

Use today's date in YYYY-MM-DD format (UTC).

If `ALREADY_BUMPED=true` and a section for `NEW_VERSION` already exists, append new bullets to existing sections, don't duplicate the header.

## Edge case: empty categories

Don't emit empty headers. If there are no "Fixed" entries, don't write `### Fixed\n`.

Continue to [12-todos.md](12-todos.md).
