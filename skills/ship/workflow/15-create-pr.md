# Step 15: Create PR/MR

## Check if PR exists

**GitHub:**
```bash
gh pr view --json url -q .url 2>/dev/null
```

**GitLab:**
```bash
glab mr view --output json 2>/dev/null | jq -r '.web_url // empty'
```

If a URL prints → PR/MR already exists. **Update its body** instead of creating a new one (see "Update existing" below).

## Build the body

Use the template at [references/pr-body-template.md](../references/pr-body-template.md).

Fill in:
- **Summary** — 1-3 bullets, why this change, not what (the diff shows what)
- **Test plan** — checkboxes for what reviewers should verify
- **Review notes** — findings from steps 8 + 9 (P0 fixed, P1 noted)
- **Coverage** — gaps deferred from step 6
- **Plan completion** — items deferred from step 7 (if any)
- **Adversarial** — verdict from step 9

## Title format

`v<NEW_VERSION> <type>: <one-line summary>`

Where `<type>` is from conventional commits (`feat`, `fix`, `chore`, etc.) and matches the dominant commit type on the branch.

If `NEW_VERSION` is empty (user opted out of versioning), drop the `v<NEW_VERSION>` prefix.

Example: `v1.4.0 feat: add OAuth login flow`

## Create

**GitHub:**

```bash
gh pr create --title "$TITLE" --body "$(cat <<'EOF'
$BODY
EOF
)"
```

Use HEREDOC to preserve newlines. The variables are filled in by you, not shell-substituted at runtime — emit them as literal strings.

**GitLab:**

```bash
glab mr create --title "$TITLE" --description "$(cat <<'EOF'
$BODY
EOF
)" --target-branch "$BASE"
```

## Update existing PR

```bash
# GitHub
gh pr edit --title "$TITLE" --body "$BODY"

# GitLab
glab mr update <iid> --title "$TITLE" --description "$BODY"
```

Always update both title and body — the version may have moved up since the last `/ship` run.

## Output

Print the URL on its own line so the user can click it:

```
https://github.com/<org>/<repo>/pull/<N>
```

Done.
