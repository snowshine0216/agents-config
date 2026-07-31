# Step 7: Plan completion audit

If a plan file exists for this branch, verify every item is done before shipping.

## Locate the plan

Check (in order):

```bash
# Most common locations
ls plans/*.md 2>/dev/null
ls docs/plans/*.md 2>/dev/null
ls PLAN.md 2>/dev/null
ls .claude/plans/*.md 2>/dev/null
```

If multiple plans exist, pick the most-recently-modified.

If no plan file exists, skip this step silently. The user didn't write one — that's their choice.

## Read the plan

Look for actionable items. Common formats:

- `- [ ]` / `- [x]` checkboxes
- Numbered lists with verbs ("1. Add X", "2. Update Y")
- "Tasks", "TODOs", "Implementation steps" sections

Extract each item. For each, decide if it's:
- **DONE** — clearly implemented in the diff
- **NOT DONE** — referenced in plan but no matching diff change
- **OUT OF SCOPE** — explicitly marked deferred / future / out of scope

## Cross-reference against diff

For each NOT DONE item, grep the diff:

```bash
git diff <base>...HEAD | grep -i "<keyword from item>"
```

If the keyword appears, mark DONE. If not, the item is genuinely missing.

## Gate logic

| State | Action |
|-------|--------|
| All items DONE | continue silently |
| Some NOT DONE, but explicitly OUT OF SCOPE in plan | continue silently |
| Some NOT DONE, no scope marker | ask user (see below) |

## Ask user

```
AskUserQuestion:
"Plan items not done yet: <list>. Ship anyway?"
- A) Ship — these are deferred to a follow-up PR (recommended for green-light scope)
- B) Stop — let me finish these items first
- C) Mark as OUT OF SCOPE in the plan and continue
```

A → continue, note "Plan completion" section in PR body listing deferred items.
B → stop the workflow.
C → edit the plan file to mark items, then continue.

Continue to [08-pre-landing-review.md](08-pre-landing-review.md).
