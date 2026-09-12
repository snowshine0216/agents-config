# Step 12: TODOS.md update

## Staged workflow

Run this step in the staged pre-evidence route. Edit `TODOS.md` only when its exact change is required by the active packet and it is an approved owned path. An unowned ordinary-release TODO mutation is skipped; deferred findings remain in the stage receipt instead. If the milestone requires the file change but ownership is absent, stop for an approved ownership amendment. Ordinary non-stage shipping continues with the behavior below.

## If TODOS.md doesn't exist

Skip silently. Don't proactively create one — the user didn't ask.

## If TODOS.md exists

### 1. Mark completed items

Read TODOS.md. For each `- [ ]` item:

- grep the diff for the item's keywords. If clearly addressed by the diff, flip to `- [x]`.
- If ambiguous, leave as `- [ ]`.

Be conservative — only mark items that are clearly done. False positives are worse than missed completions here.

### 2. Add new items

If steps 6 (coverage gaps deferred), 7 (plan items deferred), or 8 (P1 review findings deferred) produced anything, append them as new `- [ ]` items in the appropriate section.

Suggested sections:
- `## Tests` — coverage gaps
- `## Followups` — deferred features
- `## Tech debt` — refactor candidates from review

If the section doesn't exist, create it.

### 3. Skip noise

Don't:
- Reformat unrelated entries
- Reorder sections
- "Clean up" old `- [x]` entries (the user might want them as history)

Staged shipping continues to [05-run-tests.md](05-run-tests.md). Ordinary non-stage shipping continues to [13-commit.md](13-commit.md).
