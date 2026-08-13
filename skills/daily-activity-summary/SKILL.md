---
name: daily-activity-summary
description: Summarize a user's work for a specific day across all Git repositories under a folder, including merged or open PRs, commits, direct-to-branch work, staged changes, uncommitted edits, untracked files, investigations, documentation, and testing. Use when the user asks for a daily update, end-of-day recap, what they did today, today's accomplishments, or an action-and-value status summary, especially when they explicitly request non-PR activity.
---

# Daily Activity Summary

Produce an evidence-based recap of **what the user did and the value**. Do not merely list commits or PR titles.

## Collect evidence

1. Treat the user's requested folder as the root. Default to the current working directory.
2. Treat “today” as the user's local calendar day unless they specify another date or timezone.
3. Run:

   ```bash
   python3 "$HOME/.codex/skills/daily-activity-summary/scripts/collect_activity.py" --root "$PWD"
   ```

   The collector also checks `~/Documents/Repository/qa-skills/output` for non-Git files updated that day. Pass `--extra-dir PATH` to include another non-Git activity folder. Pass `--date YYYY-MM-DD` when needed. Add `--skip-prs` only when GitHub access is unavailable or the user asks for local-only evidence.
4. Inspect the meaningful commits, same-day dirty files, and files listed under `EXTRA_DIRECTORY`. Use `git show`, `git diff`, `git diff --cached`, file headings, or targeted reads to understand outcomes and value. Describe extra-directory items as non-PR activity; do not imply that they were committed or shipped.
5. Check PR metadata when available. Do not infer that every commit belongs to a PR. Label direct commits and working-tree work as non-PR activity.

## Evidence rules

- Distinguish clearly among:
  - shipped or merged work;
  - committed but non-PR work;
  - ongoing staged, unstaged, or untracked work;
  - investigation, testing, documentation, planning, and knowledge capture.
- Count a dirty file as today's activity only when its file content or timestamp supports that conclusion. A dirty worktree may contain old work.
- Count an `EXTRA_DIRECTORY` file only when its timestamp falls on the requested local calendar day. Exclude generated dependencies, caches, build output, and `.DS_Store`; summarize the substantive artifact or investigation it represents rather than listing every file.
- Exclude generated dependencies, caches, build output, `.DS_Store`, and unrelated stale changes unless evidence shows they were part of today's work.
- When multiple commits are parts of one outcome, synthesize them into one accomplishment.
- Use PR counts and links when verified. State when PR lookup was unavailable.
- Mention the evidence cutoff time when the user may still be working.
- Never expose credentials, tokens, private remote URLs, or sensitive file contents.

## Write the update

Lead with the workstreams that delivered the most value. For every item, pair the action with its impact:

```text
- What I did: Completed the live acceptance cycle and fixed validator gaps.
  Value: Prevents silently omitted test scope and improves plan reliability.
```

Natural prose is preferred; the literal labels are optional. Keep the default recap concise: usually 4–7 grouped bullets plus a one-sentence overall summary.

Separate completed work from in-progress/non-PR work when that distinction matters. Include concrete identifiers such as repository, feature, ticket, version, or PR number only when they improve clarity.

Do not include raw commit counts, insertion totals, or filenames unless they meaningfully explain the result. Do not claim authorship solely because a commit exists in a local clone; confirm author identity or rely on the surrounding evidence.
