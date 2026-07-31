---
name: quiz-me
description: Generate a change report with context and intuition, then quiz the user on the changes until they pass — a comprehension gate before merging. Use when the user says "quiz me", "/quiz-me", wants to understand a branch/PR/diff before merging, or asks to be tested on recent changes. Also accepts a doc or codebase area as the quiz subject.
---

# Quiz Me — comprehension gate before merge

Purpose: transfer understanding of a change to the user — before merge when the target
is pending, retrospectively when it already landed. Never merge anything yourself from
this skill.

## Target resolution

Argument may be: a PR number/URL, a branch, a file/doc path, a codebase area, or empty.
- Empty → current branch's diff vs its base (`git diff <base>...HEAD`), where `<base>`
  is the upstream branch if set, else the merge-base with the repo's default branch;
  if already on the default branch, use the most recently merged PR
  (`gh pr list --state merged --limit 1`).
- PR → `gh pr diff <n>` + PR description.
- Doc/area → read the doc or explore the area; quiz on its content instead of a diff.

## Scope guard (run first)

If the diff is mechanical — under ~30 changed lines with no logic/design content
(renames, version bumps, formatting, config value tweaks) — say a quiz is not
warranted for this change, give a 3-line summary instead, and stop unless the user
insists.

## Step 1 — Change report

Write a report (markdown in chat; add an HTML artifact only if the user asks) with:
1. **Context** — why this change exists; what problem/trigger preceded it.
2. **What changed** — by concern, not by file: data/state, interfaces, control flow.
3. **Intuition** — the mental model: how you'd explain the design to a colleague,
   including the one non-obvious decision most likely to surprise a future reader.
4. **Trade-offs & rejected alternatives** — what was deliberately not done and why.
5. **Gotchas** — anything a maintainer could break by editing naively.

Keep it honest: if the change came from subagents, read the actual diff yourself;
do not quiz from memory of a plan.

## Step 2 — Quiz

5–8 questions, one at a time, hardest last — via AskUserQuestion when available, else
one plain-chat question per message. Requirements:
- Questions must NOT be answerable by pattern-matching the report text. Ask
  understanding questions: "what breaks if X is removed", "why was Y chosen over Z",
  "where would you look first if symptom S appears", "which invariant does this
  guard protect".
- Every question includes plausible distractors (wrong answers a skimmer would pick).
- At least one question about a deviation/gotcha, and one about verification
  ("how was this proven to work?").

## Step 3 — Score and gate

- Correct → confirm in one line, move on.
- Wrong → explain the correct answer and WHY the chosen distractor is wrong, then
  continue; queue a rephrased variant of that question after the remaining ones (if it
  was the last question, ask the variant immediately).
- Pass = all questions (including re-asked variants) answered correctly. On pass, close
  by target state: open PR / unmerged branch → "Quiz passed — you can merge with
  `<exact command>`"; already-merged or non-code target → "Quiz passed — you now
  understand what landed in <target>" with no merge command. On persistent fails,
  point to the exact files/report sections to re-read and offer to re-quiz.

Do not soften the gate: a failed quiz means the user does not yet understand the
change; say so plainly.
