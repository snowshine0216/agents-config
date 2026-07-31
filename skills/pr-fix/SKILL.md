---
name: "pr-fix"
description: "Fetches unresolved review comments on a GitHub PR, fixes valid ones, replies to and resolves each thread, then commits and pushes. Use for requests to address or resolve PR review feedback."
---

# pr-fix

Automated loop: fetch unresolved PR review threads, fix the valid ones, reply,
resolve, commit, and push. Run straight through without asking for confirmation
unless a thread is being rejected as invalid.

## Quick start

    /pr-fix https://github.com/OWNER/REPO/pull/123
    /pr-fix 123          # PR number; OWNER/REPO inferred from cwd
    /pr-fix              # infer the PR from the current branch

## Workflow

1. **Identify the PR.** From the arg (URL or number); else infer from the branch
   with `gh pr view --json number,url,headRefName`. Get OWNER/REPO from the URL
   or `gh repo view --json owner,name`.

2. **Fetch unresolved threads:** `scripts/fetch-threads.sh OWNER REPO PR_NUMBER`.
   Returns a JSON array; each thread has `id`, `path`, `line`, `isOutdated`, and
   `comments`.

3. **Classify each thread:**
   - `actionable-valid` — a real, in-scope fix. Do it.
   - `invalid-or-wont-fix` — wrong, out of scope, or a matter of taste. Decline.
   - `already-addressed` — current code already satisfies it (often `isOutdated`).

   Show the classification table ONLY if any thread is being rejected as invalid;
   otherwise proceed silently.

4. **Check out the PR branch** if not on it: `gh pr checkout PR_NUMBER`. Never
   work on `main`, `master`, or `m2021`. Fix every `actionable-valid` thread.

5. **Run tests** if a command is discoverable — `package.json` (`npm test`),
   `Makefile` (`make test`), or `*.bats` (`bats .`). Skip if none is found.

6. **Commit** `fix: address PR review comments`, then **push** (never
   force-push).

7. **Reply + resolve each thread.** Reply with what was done (or why declined),
   then resolve it:

       gh api graphql -f threadId="$TID" -f body="$MSG" -f query='
         mutation($threadId:ID!,$body:String!){
           addPullRequestReviewThreadReply(
             input:{pullRequestReviewThreadId:$threadId,body:$body}){comment{id}}}'
       scripts/resolve-thread.sh "$TID"

8. **Re-fetch and loop.** Repeat steps 2-7 until no unresolved `actionable-valid`
   threads remain. Cap at 3 iterations, then report what is left.

9. **Final report:** a table of comment -> action -> commit SHA.

## Notes

- Never force-push and never rewrite history on the PR branch.
- `isOutdated: true` usually means already-addressed — verify against current
  code before resolving.
- Decline invalid threads politely in the reply, then resolve them too so the
  unresolved count reaches zero.
