# Step 12: TODOS.md update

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

Continue to [13-commit.md](13-commit.md).
