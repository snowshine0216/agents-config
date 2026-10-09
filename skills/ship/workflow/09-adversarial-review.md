# Step 9: Adversarial review

For staged work, supply the active packet and exact patch for packet-owned paths and hunks. Preserve foreign work and exclude it from findings; do not inspect an all-diff working-tree projection as if the stage owned it. The ordinary non-stage prompt below retains its full branch-diff scope.

One subagent whose only job is to try to break the change.

## Dispatch

```
Agent({
  description: "Adversarial review",
  subagent_type: "general-purpose",
  prompt: <see below>
})
```

Prompt template:

```
You are an adversarial reviewer. The diff between `origin/$INTEGRATION_TARGET` and `HEAD` must merge today. Your job: find the case that breaks it.

Spend your effort on:
1. Race conditions — concurrent calls, async ordering, shared state, retry loops
2. Edge inputs — empty, null, very large, malformed, unicode, leading/trailing whitespace, NaN, Infinity, negative numbers, overflow
3. Failure modes — network timeout mid-request, disk full, OOM, partial writes, dependency unavailable
4. Concurrency with the existing system — what if two of these run at once? What if one is canceled mid-flight?
5. Security — what input would a hostile user provide? Where does untrusted data flow?
6. State corruption — what happens after a crash partway through?

For each attack vector, describe:
- The exact scenario (concrete inputs / timing)
- What would break
- Severity (P0 = data loss / security / crash, P1 = degraded UX, P2 = cosmetic)

Use git diff and Read tools. Output under 400 words. End with a one-line verdict: "BREAKS" (P0 found) / "RISKS" (only P1/P2) / "CLEAN" (no attack succeeded).
```

## Handle the verdict

| Verdict | Action |
|---------|--------|
| BREAKS | AskUserQuestion: fix now / note + ship / stop (same shape as step 8) |
| RISKS | note in PR body, continue |
| CLEAN | note "Adversarial review: clean" in PR body, continue |

## Codex secondary (optional)

If `codex` CLI is installed (`which codex` succeeds), additionally run:

```bash
codex exec --skip-git-repo-check --quiet --search "Review the diff against origin/$INTEGRATION_TARGET. Find any bug that would cause production incident. Report under 200 words."
```

Include findings under "Adversarial Review (Codex)" in the PR body. Skip silently if `codex` not installed.

Staged shipping continues to [07-plan-completion.md](07-plan-completion.md). Ordinary non-stage shipping continues to [10-version-bump.md](10-version-bump.md).
