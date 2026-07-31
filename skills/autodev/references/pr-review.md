# Phase 2 · Step 8 (parallel) — PR review

Goal: independent second-pass review of the open PR. Use `code-review` when installed or a direct `reviewer` fallback. This is one of the two post-ship dispatches and adds fresh eyes after the PR exists.

## REQUIRED DISPATCH

```
Dispatch(role="reviewer", ...)
```

See [subagent-prompts.md](subagent-prompts.md) → "PR review" for the full template.

## How it fits the loop

PR review runs **in parallel with the post-ship behavioral verifier** — dispatch both in a single message after ship: one `Dispatch(role="reviewer", ...)` for the qa-or-verify XOR branch (based on `Project type:` in MASTER-PLAN.md), one `Dispatch(role="reviewer", ...)` for pr-review. Review is already produced inside `ship` and does not need a separate task. Findings feed [triage-fix.md](triage-fix.md).

## Relationship to `ship`'s built-in review

Two reviewers, **not duplicates**:

| | `ship` steps 8+9 | `code-review` (this phase) |
|---|---|---|
| When | During ship, before push | After PR is opened |
| Surface | Pre-push diff | Open PR with full GitHub context |
| Context | Local working tree | git blame, prior PR comments on same files, comment compliance |
| Output destination | `items/<id>-review.md` (captured by orchestrator) | Posted gh comment + parsed into `items/<id>-pr-review.md` |
| Filtering | None — all findings surface | Canonical skill policy or direct reviewer evidence |

Both gate the merge. Together they catch different classes of bugs.

## Canonical `code-review` path

1. Eligibility check (draft? closed? already reviewed by us?).
2. Identify relevant `AGENTS.md / CLAUDE.md` files for the modified paths.
3. Independent reviewers may run in parallel:
   - AGENTS.md / CLAUDE.md compliance
   - Shallow bug scan (no extra context — just the diff)
   - Git blame + history context for the modified code
   - Prior PRs that touched these files (comment context)
   - Code-comment compliance (in-file guidance)
4. Score or otherwise filter findings using the canonical skill's policy.
5. Filter to findings ≥80 confidence.
6. Post a gh PR comment with the surviving findings (or "No issues found").

The autodev pr-review subagent waits for `code-review` to complete, then:
1. Fetches the posted comment via `gh api repos/<owner>/<repo>/issues/<N>/comments`.
2. Parses findings (count, classifications).
3. Writes `items/<id>-pr-review.md`.

## Verdict file (`items/<id>-pr-review.md`)

First line MUST start `Verdict: `.

```
Verdict: PASS-WITH-NITS
Source: code-review on PR #<N>
PR comment URL: <gh permalink>
Findings: <N>
  - <file:line> — <nit|latent-bug|blocker> — <one-line description>
```

| Verdict | Condition |
|---|---|
| PASS | `code-review` posted "No issues found" or did not post (filtered everything below 80 confidence). |
| PASS-WITH-NITS | One or more findings, all classified as nits / stylistic. |
| FAIL | Any finding classified as a real bug (≥80 confidence) in the PR comment. |

## When `code-review` is unavailable

Dispatch the `reviewer` role directly against the open PR/diff. Read applicable instruction files, inspect changed behavior and tests, use history when it materially helps, and cite file/line evidence. Write the normal verdict with:

```
Source: direct reviewer role
Fallback used: code-review unavailable
PR comment URL: n/a
```

This is a real review, not a skip. A missing canonical skill never creates a fabricated PASS.

## Apply `verification-before-completion`

The pr-review subagent must:
1. Actually invoke `code-review` (not assume the verdict).
2. Read the posted comment (not infer from `code-review`'s exit).
3. Cite the comment URL on the canonical path or cited diff/file evidence on the fallback path.

The iron law: "trust agent success report" is a red flag. Verify the comment landed on the PR.

## Red flags

| Thought | Reality |
|---------|---------|
| "ship already reviewed, skip pr-review" | `ship`'s review runs against the pre-push diff. pr-review runs against the open PR with full historical context. Different scope. |
| "The findings will be the same" | The PR review runs later against a different surface and can use history and PR context. |
| "It's a trivial PR, skip" | "Trivial" is where bugs hide because no-one looks carefully. Dispatch. |
| "PR is small and I trust ship" | Trust the gate, not the size. |

## Output

1. Verify `<run-dir>/items/<id>-pr-review.md` exists and `grep -qE "^Verdict: (PASS|PASS-WITH-NITS|FAIL)"` succeeds.
2. Update PROGRESS.md PR-Review column to ✅ on PASS / PASS-WITH-NITS or ⚠️ on FAIL. There is no skip state for an unavailable canonical skill.
3. Mirror `<id>-pr-review` completion to the runtime task API when available.
4. Proceed to [triage-fix.md](triage-fix.md) once all three post-ship verdicts have reported: (qa|verify) + review (from ship) + pr-review.
