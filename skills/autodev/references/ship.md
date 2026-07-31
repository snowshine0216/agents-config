# Phase 2 · Step 5 — Ship (Open PR)

Goal: get the sub-branch pushed and a PR opened against the feature branch, with consistent title/body across all items in the run.

## Hard rule: one PR per item

**Every IN-scope item gets its own PR.** No `git merge` shortcut. No "I'll open the PR at the end after all items are done." No retroactive rollup. The merge phase ([merge.md](merge.md)) refuses to land work that wasn't shipped through this phase, and the [phase-gate.md](phase-gate.md) check fails without a PR URL in the evidence cell.

The only legitimate way to deviate is an **explicit `--rollup` opt-in** from the user in this turn (see [../SKILL.md](../SKILL.md) → "One PR per item (canonical contract)"). If the user did not say `--rollup`, this is per-item.

Before proceeding, re-read [red-flags.md](red-flags.md) — the rationalizations "I'll just merge locally" and "I'll open one PR at the end" are exactly what this rule prevents.

## What ship does (three jobs in one invocation)

`ship` is not just "open a PR." A single invocation performs three jobs that the orchestrator must NOT duplicate:

1. **Opens the PR** against the feature branch.
2. **Updates docs** — CHANGELOG, TODO, and README as relevant (these are part of `ship`'s own workflow steps; the orchestrator does not run a separate doc-update phase).
3. **Runs steps 8+9 review** (pre-landing parallel + adversarial), the output of which is captured into `items/<id>-review.md` (see the "Capturing ship's built-in review" section below for the mechanics).

These three are inseparable in `ship`'s workflow — the orchestrator never dispatches a parallel review subagent when ship succeeds.

## REQUIRED SKILL — fallback chain

The orchestrator (this session) drives the ship workflow — **not** the implementation subagent. Centralizing PR creation in the orchestrator prevents drift in titles/bodies across items.

Try in order, picking the first available:

| Tier | Skill | Produces review? | Notes |
|---|---|---|---|
| 1 (primary) | `ship` | Usually — capture its review evidence when present | Use through the runtime's skill mechanism. |
| 2 (last resort) | bare `gh pr create` | No | Orchestrator dispatches a `reviewer` fallback inside this phase. |

In Codex, invoke the primary as `$ship`; other runtimes use their native skill mechanism.

## Capturing `ship`'s built-in review (primary path)

When `ship` produces review findings, they become the autodev review verdict. Look for explicit review blocks. If the report lacks review evidence, do not infer "no findings" from a clean exit; run the direct `reviewer` fallback before completing ship. Capture the result into `<run-dir>/items/<id>-review.md` before proceeding:

1. Parse `ship`'s return for its review findings (look for sections matching "Pre-landing review" / "Adversarial review" / step 8/9 output in the skill's report).
2. Classify each finding as blocker / latent / nit using the same rubric as [review.md](review.md).
3. Write `items/<id>-review.md` with first line:
   - `Verdict: PASS` — no findings
   - `Verdict: PASS-WITH-NITS` — only nits
   - `Verdict: FAIL` — any blocker or latent bug
4. Body: `Source: ship review` or `Source: direct reviewer role`, then every finding with file:line + classification.
5. Commit the verdict file.

If the skill did not surface review evidence, dispatch the `reviewer` fallback per [review.md](review.md). The verdict file is non-optional regardless of which path produced it.

**Apply `verification-before-completion` here:** do not write the verdict file before reading `ship`'s actual output in this message. "Ship returned without errors, so review must have passed" is a red flag, not a verdict.

## ship review can demand fixes before push

`ship` step 9 (adversarial review) can refuse to push if it surfaces blockers. If `ship` halts before opening the PR with a "review surfaced P0/critical issues" message:

1. Capture the findings into a temporary `items/<id>-ship-blocked.md` (NOT `<id>-review.md` yet — there's no PR to point it at).
2. Route through [triage-fix.md](triage-fix.md) with the findings as inputs.
3. After fixes, re-invoke `ship`. Loop until it pushes successfully.
4. Once `ship` opens the PR, capture the (now-clean) review output into `items/<id>-review.md` as above.

This is a phase ordering subtlety unique to `ship`'s built-in review — it can block ship itself, not just gate merge.

## autodev-specific overrides

When the ship tool (`ship` or bare `gh`) asks for inputs, supply:

- **Base branch:** the feature branch from Phase 0. This MUST be a non-protected branch (see [protected-branches.md](protected-branches.md)) unless the user explicitly opted into a protected-branch merge in their invocation this turn. If the ship tool infers a protected base (e.g. it autodetected `main`), override it back to the feature branch — do not let it open the PR against `main`/`master`/`m2021`/etc by default
- **Head branch:** the sub-branch from [branch.md](branch.md)
- **Title format:** `<type>(<scope>): <one-line summary> (<id>)` — the `(<id>)` suffix is mandatory so PR lists stay scannable
- **Body template:**

  ```markdown
  ## Summary
  - <2-3 bullets from the spec>

  ## Spec
  [link to <id>-spec.md in the run dir]

  ## Test plan
  - [x] <what the impl subagent verified>
  - [ ] <what QA will verify>
  ```

## When `ship` is not available

Tier-2 fallback — bare `gh pr create`:

```
gh pr create \
  --base <feature-branch> \
  --head <sub-branch> \
  --title "<type>(<scope>): <one-line summary> (<id>)" \
  --body "$(cat <<'EOF'
## Summary
- <2-3 bullets from the spec>

## Spec
[link to <id>-spec.md]

## Test plan
- [x] <what the subagent verified>
- [ ] <what QA will verify>
EOF
)"
```

Log the fallback in PROGRESS.md so the user can install `ship` later. **Dispatch the `reviewer` fallback per [review.md](review.md)** — the verdict file is non-optional.

## Output

Capture the PR number AND the PR URL. Then **write the ship artifact** at `<run-dir>/items/<id>-ship.md`. This is symmetric with the QA and review verdict files — it survives on disk so resume works without GitHub access, and the [merge.md](merge.md) gate can verify it with `test -f` before any merge.

Required artifact format (first two lines exact):

```
PR: <full URL, e.g. https://github.com/org/repo/pull/123>
Mode: A   # or B for --rollup (see ../SKILL.md → "PR shape: Mode A vs Mode B")
Branch: <sub-branch>
Base: <feature-branch or whatever the PR opened against>
Title: <PR title>
```

In **Mode B (`--rollup`)**, the per-item ship phase still writes this file — the PR URL points to the *rollup* PR (same URL across all items), and `Mode: B` records that no per-item `gh pr merge` will happen for this item (merge phase uses `git merge --no-ff` instead). See [../SKILL.md](../SKILL.md) → "PR shape: Mode A vs Mode B".

Commit the ship artifact and review verdict. Update PROGRESS.md only after both exist; then mirror `<id>-ship` completion to the runtime task API when available.

Proceed to the two post-ship verifiers **in parallel when supported** ((qa ⊕ verify) ‖ pr-review), using two role-based dispatches:

- **Exactly one of** (based on the project-type flag in MASTER-PLAN.md — never both):
  - [qa.md](qa.md) — `qa` subagent → `items/<id>-qa.md` (web projects)
  - [verify.md](verify.md) — `verify` subagent → `items/<id>-verify.md` (non-web projects)
- [pr-review.md](pr-review.md) — canonical `code-review` or direct `reviewer` fallback → `items/<id>-pr-review.md`

All three post-ship verdicts ({qa|verify}, review, pr-review) feed [triage-fix.md](triage-fix.md). The loop exit contract requires all three PASS / PASS-WITH-NITS. (The review verdict comes from `ship`'s steps 8+9, captured inline above — not a separate dispatch — but it still counts toward the 3-verdict exit contract.)
