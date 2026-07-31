# Phase 2 · Step 6 — Code review (verdict capture)

Goal: produce `<run-dir>/items/<id>-review.md` — the in-flow code review verdict file that the merge gate checks. Ship owns this artifact: capture the canonical ship skill's review when available, otherwise run a `reviewer` fallback inside the ship phase. There is no separate review task.

See [ship.md](ship.md) for review ownership and fallback mechanics.

## How it fits the loop

Review is completed inside ship. After ship, this phase only confirms the verdict file exists; post-ship dispatches are exactly `(qa ⊕ verify) ‖ pr-review` when concurrency is available.

## Confirm `ship`'s capture

After [ship.md](ship.md) completes, the verdict file should already exist. Confirm:

```
test -f <run-dir>/items/<id>-review.md
grep -qE "^Verdict: (PASS|PASS-WITH-NITS|FAIL)" <run-dir>/items/<id>-review.md
grep -qE "^Source: (ship review|direct reviewer role)" <run-dir>/items/<id>-review.md
```

If all three succeed, this phase has nothing to do — proceed to the post-ship verifiers.

## If the ship skill did not capture review

Before ship can complete, dispatch a `reviewer` against the actual branch diff and write the same verdict format with `Source: direct reviewer role`. The fallback must inspect the diff and cite file/line evidence; a clean ship exit is not review evidence.

## Triage

Review findings feed into [triage-fix.md](triage-fix.md). The key rule: **default to fixing latent bugs.** Shipping a known-broken edge case to save 5 minutes is the wrong trade — the user trusts you to keep quality up.

## Apply `verification-before-completion`

- Do not flip the review column to ✅ without `grep`ing the actual verdict file in this message.

## Output

1. Verify `<run-dir>/items/<id>-review.md` exists and `grep -qE "^Verdict: (PASS|PASS-WITH-NITS)"` succeeds — without the file, review did not happen and the [merge.md](merge.md) gate will refuse.
2. Update PROGRESS.md review column to ✅ on PASS / PASS-WITH-NITS, ⚠️ on FAIL — with the verdict file path in the evidence cell.
3. Do not create a separate review task. The ship phase remains incomplete until both ship and review artifacts exist.
4. Proceed to [triage-fix.md](triage-fix.md) once all three verdicts (qa or verify + review + pr-review) have reported.
