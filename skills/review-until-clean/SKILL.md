---
name: "review-until-clean"
description: "Runs a code-review, fix, commit, and re-review loop on the current branch until no blocker or important findings remain. Use when the user asks to review and fix repeatedly until clean."
---

# Review Until Clean

Automate the manual "review, fix all, commit, push, review again" cycle. Run
straight through without asking for confirmation between rounds — the user asked
for the loop, so run it until clean or the round cap is hit.

## Preconditions (check first, abort if unmet)

- Run `git rev-parse --abbrev-ref HEAD`. If the branch is `main`, `master`, or
  `m2021`, **abort** and tell the user to switch to a feature branch — this skill
  commits fixes and must never do so on a mainline.
- Run `git status --porcelain`. If the tree is dirty, commit the pending work or
  `git stash` first so each round's fixes land as their own commit. State which
  you did.

## One round

1. **Review.** Use the `requesting-code-review` skill when available. Otherwise
   perform an independent review over the branch diff from the merge base
   (`git merge-base HEAD <base>` then `git diff <mergebase>...HEAD`; the base is
   usually main/master/develop).
2. **Classify** every finding as **blocker** / **important** / **nit**.
3. **Fix all blockers and important findings.** If subagents are available and
   explicitly permitted, dispatch independent findings in parallel; otherwise
   fix them directly. Fix coupled findings together. Fix trivial nits and defer
   the rest to the final report.
4. **Verify each fix by re-reading the changed code** — never mark a finding
   fixed from memory.
5. **Test.** Discover the test command (package.json scripts, Makefile, pytest,
   go test). Run it if found. A round with failing tests is not clean.
6. **Commit** `fix: review round N findings`. If
   `git rev-parse --abbrev-ref --symbolic-full-name @{u}` shows an upstream,
   `git push`.

## Loop control

- Re-review after committing. **Exit when a round reports zero blockers AND zero
  unaddressed important findings.**
- **Hard cap: 5 rounds.** If still not clean at round 5, stop and report the
  remaining findings honestly — do not loop forever.

## Final report

- Per-round table: round, findings found, fixed, deferred.
- Remaining nits (with file:line), and any findings left unresolved at the cap.
- Commits made (short hash + subject); whether they were pushed.

## Red flags (stop and re-read before exiting a round)

- Never mark a finding fixed without re-reading the fixed code.
- Never make a finding disappear by deleting or weakening its test — that hides
  the bug, it does not fix it.
- A truthful "still failing after 5 rounds" beats a false "clean". Report reality.
- Don't reclassify a blocker as a nit to exit early. Severity comes from the
  reviewer, not from a desire to finish.

## Quick start

User: "review until clean"

1. `git rev-parse --abbrev-ref HEAD` → `feat/checkout` (not mainline, proceed).
2. `git status --porcelain` → empty (clean, proceed).
3. Round 1: `requesting-code-review` finds 2 blockers + 1 nit.
   Fix both blockers (parallel fix subagents), re-read the fixes, run `npm test`
   (green), commit `fix: review round 1 findings`, push.
4. Round 2: re-review finds 0 blockers, 0 important. **Clean.** Print the report.
