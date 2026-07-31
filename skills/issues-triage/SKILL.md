---
name: "issues-triage"
description: "Fetches open GitHub issues for a repo, validates each against the codebase, fixes the valid ones on a branch with a PR, and closes invalid ones with an explanatory comment. Use when the user says \"review the issues\", \"fix the github issues\", \"fix valid issues and close invalid ones\", or provides a GitHub issues URL."
---

# Issues Triage

Review open GitHub issues for a repository via the `gh` CLI, then fix the valid ones and close the invalid ones. Distinct from the `triage` skill, which moves issues through a project-tracker state machine using role labels — this skill is gh-CLI-driven with fix-or-close semantics.

## 1. Fetch open issues

Determine the repo: use `--repo owner/name` parsed from any GitHub URL in the invocation, otherwise the current directory's `gh` default.

```
gh issue list --state open --json number,title,body,labels
```

Read a specific issue's detail when needed: `gh issue view N --json number,title,body,labels,comments`.

## 2. Investigate each issue against the code

For every issue, decide one verdict against the actual codebase:

- **valid** — reproducible / correct claim, has a code-level fix. Cite files and lines.
- **invalid** — not a bug, wontfix, out of scope, already fixed, stale, or duplicate. Cite evidence.
- **needs-info** — plausible but missing repro, version, or details.

When there are **more than 3 issues**, spawn parallel investigation subagents (one per issue or small batch). Each subagent returns `valid | invalid | needs-info` plus concrete evidence (file:line, repro result, duplicate issue number). Do not let a subagent modify code — investigation only.

## 3. Present the triage table

| # | Title | Verdict | Evidence | Planned action |
|---|-------|---------|----------|----------------|

If the user's invocation already authorized fix-and-close (e.g. "fix them if valid, close them if invalid"), proceed. Otherwise present the table and wait for confirmation before changing anything.

## 4. Fix the valid issues (one branch, one PR)

- Never commit to `main`, `master`, or `m2021`. Create a branch, e.g. `issues-triage/fix-batch`.
- If the working tree is dirty, use a git worktree for isolation instead of stashing.
- **One commit per issue**, message referencing it: `Fix login crash on empty token (#12)`.
- Verify before claiming fixed: discover and run the test command (`package.json` scripts, `pytest`, `cargo test`, `make test`, CI config). Report real output.
- Push the branch and open **one** PR whose body lists every fixed issue as `Fixes #N` so they auto-close on merge.

```
git switch -c issues-triage/fix-batch
# ...commits...
git push -u origin issues-triage/fix-batch
gh pr create --title "Triage fixes" --body "Fixes #12
Fixes #15"
```

## 5. Close the invalid issues

Close with a polite comment explaining the reasoning (not a bare close):

```
gh issue close N --comment "Thanks for the report. Closing as <reason> — <evidence>. Happy to reopen if <condition>."
```

Use this for wontfix, out-of-scope, already-fixed, stale, and duplicate (link the canonical issue).

## 6. Handle needs-info

Leave the issue open. Comment asking for the specific missing pieces (repro steps, version, logs). If the repo uses labels, apply a `needs-info`-style label when one exists (`gh issue edit N --add-label needs-info`).

## 7. Final report

Summarize as a table: issue → verdict → action taken → PR/commit or close reason. State plainly which fixes were verified by tests and which were not. List anything left open and why.
