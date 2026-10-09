# Step 8: Pre-landing review (parallel subagents)

For staged work, give both reviewers the packet identity plus an exact patch limited to packet-owned paths and hunks. Preserve foreign work: reviewers must not treat the full working tree, index, or all-diff output as stage scope. Bind every finding to a work-item/requirement ID. The ordinary non-stage prompts below retain their full branch-diff behavior.

Dispatch TWO subagents in parallel. Single message with two Agent tool calls.

## Subagent 1: code review

```
Agent({
  description: "Pre-landing code review",
  subagent_type: "pr-review-toolkit:code-reviewer",
  prompt: <see below>
})
```

Prompt template:

```
Review the diff between `origin/$INTEGRATION_TARGET` and `HEAD` for code quality issues that would block landing.

Focus on:
- Bugs introduced by this change (logic errors, off-by-one, null derefs, race conditions)
- Security issues (injection, secrets, auth bypass, OWASP top 10)
- Performance regressions (N+1 queries, sync I/O in hot paths, unbounded loops)
- API surface changes that break callers
- Test gaps for new behavior

Do NOT flag:
- Style preferences (the project's linter handles those)
- Naming bikeshed
- "Could be more idiomatic" suggestions without a concrete bug

Output format:
- P0 (must fix before landing): <list with file:line>
- P1 (should fix soon, doesn't block): <list>
- Notes: <anything else>

Use git diff and Read tools to inspect. Report in under 400 words.
```

## Subagent 2: silent failure hunter

```
Agent({
  description: "Silent failure / error handling review",
  subagent_type: "pr-review-toolkit:silent-failure-hunter",
  prompt: <see below>
})
```

Prompt template:

```
Hunt for silent failures, inadequate error handling, and inappropriate fallback behavior in the diff between `origin/$INTEGRATION_TARGET` and `HEAD`.

Specifically check:
- try/catch blocks that swallow exceptions without logging or rethrowing
- Fallback to default values where the failure should propagate (e.g., `value ?? null` masking a missing dependency)
- Promise rejections without handlers
- Errors converted to log lines without alerting
- API calls without timeout / retry / circuit breaker where required
- Process exit codes ignored
- Async functions called without await

For each finding, give file:line and explain what the silent failure would mask in production.

Output P0/P1/Notes same as the code reviewer. Under 300 words.
```

## Merge findings

Once both subagents return:

1. Dedupe overlapping findings (same file:line from both subagents → count once, use the more specific message).
2. Tally P0 count.
3. If P0 count > 0:
   ```
   AskUserQuestion:
   "Pre-landing review found N P0 issues: <one-line summary of each>. How to handle?"
   - A) Fix now (recommended)
   - B) Note in PR body and ship anyway (only for explicitly-deferred items)
   - C) Stop — I'll fix manually
   ```
4. If only P1/Notes: include them in the PR body under "Review Notes" but continue.

## Record findings for PR body

Save the merged findings to in-memory state for step 15 (PR body). Format:

```
## Review Notes
- P0 (fixed): <list>
- P1 (noted): <list>
- Subagents: pr-review-toolkit:code-reviewer, pr-review-toolkit:silent-failure-hunter
```

Continue to [09-adversarial-review.md](09-adversarial-review.md).
