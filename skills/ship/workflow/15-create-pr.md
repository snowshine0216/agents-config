# Step 15: Create/update PR/MR and merge to main when eligible

For Codex, rerun the [model-routing audit](../../../docs/agents/model-routing.md) immediately before PR/MR mutation or merge, with the actual candidate `HEAD`. Stop on missing/mismatched native role evidence or stale review/check revisions. A verified routing receipt does not satisfy branch protection, human review, or merge-queue gates by itself.

## Find the current request safely

Set `BRANCH` to the current feature branch and resolve the source repository/project from `origin`. Require that identity to match the push destination. Only requests whose head/source project is exactly that push destination may be retargeted, updated, or merged. If the host platform is unknown or its CLI is unavailable, stop before PR/MR operations and never push directly to `main`.

Resolve `origin`'s fetch and push URLs and normalize their host/project paths. This workflow supports exactly one fetch URL and one push URL for the same project; if either side has multiple URLs or the destinations differ, stop and report that fork or mirror remotes need separate handling. Use the normalized path and host explicitly for every hosted operation; do not rely on `GH_REPO`, `gh repo set-default`, `GLAB_REPO`, or remote-alias selection. For GitLab CLI `--repo` calls, build a credential-free URL from the normalized host/project path (preserve an HTTP(S) scheme, or use HTTPS for SSH-style remotes) so embedded credentials never enter process arguments. For GitLab API calls, URL-encode the group/project path.

```bash
set -euo pipefail
FETCH_URLS=$(git remote get-url --all origin)
PUSH_URLS=$(git remote get-url --push --all origin)
FETCH_URL_COUNT=$(printf '%s\n' "$FETCH_URLS" | awk 'END { print NR }')
PUSH_URL_COUNT=$(printf '%s\n' "$PUSH_URLS" | awk 'END { print NR }')
if [ "$FETCH_URL_COUNT" -ne 1 ] || [ "$PUSH_URL_COUNT" -ne 1 ]; then
  printf '%s\n' 'origin must have exactly one fetch URL and one push URL; stop before shipping' >&2
  exit 1
fi
FETCH_URL="$FETCH_URLS"
PUSH_URL="$PUSH_URLS"
parse_remote() {
  printf '%s\n' "$1" | python3 -c '
import sys
from urllib.parse import urlsplit

url = sys.stdin.read().rstrip("\n")
if "://" in url:
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if ":" in host:
        host = f"[{host}]"
    if parsed.scheme in ("http", "https") and parsed.port:
        host = f"{host}:{parsed.port}"
    path = parsed.path
else:
    remote = url.split("@", 1)[-1]
    if remote.startswith("["):
        closing_bracket = remote.find("]")
        if closing_bracket < 0 or remote[closing_bracket + 1:closing_bracket + 2] != ":":
            raise ValueError("invalid bracketed SCP remote")
        host = remote[:closing_bracket + 1]
        path = remote[closing_bracket + 2:]
    else:
        host, path = remote.split(":", 1)
path = path.strip("/")
if path.endswith(".git"):
    path = path[:-4]
print(f"{host}\t{path}")
'
}
FETCH_PARTS=$(parse_remote "$FETCH_URL")
PUSH_PARTS=$(parse_remote "$PUSH_URL")
if [ -z "$FETCH_PARTS" ] || [ "$FETCH_PARTS" != "$PUSH_PARTS" ]; then
  printf '%s\n' 'origin fetch and push projects differ or could not be resolved; stop before shipping' >&2
  exit 1
fi
SOURCE_HOST=$(printf '%s\n' "$PUSH_PARTS" | cut -f1)
SOURCE_PATH=$(printf '%s\n' "$PUSH_PARTS" | cut -f2-)
SOURCE_REPO="$SOURCE_PATH"
SOURCE_GH_REPO="$SOURCE_HOST/$SOURCE_REPO"
SOURCE_GLAB_SCHEME=$(printf '%s\n' "$PUSH_URL" | python3 -c '
import sys
from urllib.parse import urlsplit

scheme = urlsplit(sys.stdin.read().rstrip("\n")).scheme.lower()
print(scheme if scheme in ("http", "https") else "https")
')
SOURCE_GLAB_REPO="$SOURCE_GLAB_SCHEME://$SOURCE_HOST/$SOURCE_REPO"
SOURCE_PROJECT_PATH="$SOURCE_PATH"
SOURCE_PROJECT_ENCODED=$(printf '%s' "$SOURCE_PROJECT_PATH" | jq -sRr @uri)
if [ -z "$SOURCE_HOST" ] || [ -z "$SOURCE_REPO" ] || [ -z "$SOURCE_GH_REPO" ] || [ -z "$SOURCE_GLAB_SCHEME" ] || [ -z "$SOURCE_GLAB_REPO" ] || [ -z "$SOURCE_PROJECT_ENCODED" ]; then
  printf '%s\n' 'origin project path could not be resolved; stop before shipping' >&2
  exit 1
fi
```

Require the normalized host, project, and derived repository identifiers to be nonempty before continuing. If the URL cannot be resolved, stop before any hosted operation.

For every GitHub CLI/API call in this step, when `origin` is a `snowshine0216/*` repository and `SELF_GITHUB_PERSONAL_ACCESS_TOKEN` is set, export that value as `GH_TOKEN` for the command. Never print or log the token.

**GitHub:**
```bash
set -euo pipefail
SOURCE_REPO_VIEW=$(gh repo view "$SOURCE_GH_REPO" --json nameWithOwner -q .nameWithOwner)
SOURCE_REPO_LOWER=$(printf '%s' "$SOURCE_REPO" | tr '[:upper:]' '[:lower:]')
SOURCE_REPO_VIEW_LOWER=$(printf '%s' "$SOURCE_REPO_VIEW" | tr '[:upper:]' '[:lower:]')
test "$SOURCE_REPO_VIEW_LOWER" = "$SOURCE_REPO_LOWER"
REQUESTS_JSON=$(gh pr list --repo "$SOURCE_GH_REPO" --head "$BRANCH" --state all --limit 1000 --json url,state,mergedAt,baseRefName,headRefOid,mergeCommit,headRepository,headRepositoryOwner)
RAW_REQUEST_COUNT=$(printf '%s\n' "$REQUESTS_JSON" | jq -er 'length')
if [ "$RAW_REQUEST_COUNT" -ge 1000 ]; then printf '%s\n' 'PR lookup reached its limit; stop rather than assume there are no older matching requests.' >&2; exit 1; fi
REQUESTS=$(printf '%s\n' "$REQUESTS_JSON" | jq -e --arg sourceRepo "$SOURCE_REPO_LOWER" 'if type == "array" and all(.[]; (.headRepositoryOwner.login | type) == "string" and (.headRepositoryOwner.login | length) > 0 and (.headRepository.name | type) == "string" and (.headRepository.name | length) > 0) then [.[] | select(((.headRepositoryOwner.login + "/" + .headRepository.name) | ascii_downcase) == $sourceRepo)] else error("missing or invalid head repository identity") end')
```

Require each command to exit successfully and `SOURCE_REPO_VIEW` to equal `SOURCE_REPO`; otherwise stop. `gh pr list --head` filters by branch name, so filter its JSON by the full head repository name. If any candidate lacks a head repository identity, stop instead of treating it as no request.

**GitLab:**
```bash
set -euo pipefail
SOURCE_PROJECT_PATH="$SOURCE_PATH"
SOURCE_PROJECT_JSON=$(glab api --hostname "$SOURCE_HOST" "projects/$SOURCE_PROJECT_ENCODED")
SOURCE_PROJECT_ID=$(printf '%s\n' "$SOURCE_PROJECT_JSON" | jq -er '.id')
REQUESTS_JSON=$(glab mr list --repo "$SOURCE_GLAB_REPO" --all --source-branch "$BRANCH" --per-page 100 --output json)
RAW_REQUEST_COUNT=$(printf '%s\n' "$REQUESTS_JSON" | jq -er 'length')
if [ "$RAW_REQUEST_COUNT" -ge 100 ]; then printf '%s\n' 'MR lookup reached its page limit; stop rather than assume there are no older matching requests.' >&2; exit 1; fi
REQUESTS=$(printf '%s\n' "$REQUESTS_JSON" | jq -e --argjson sourceProjectId "$SOURCE_PROJECT_ID" 'if type == "array" and all(.[]; .source_project_id != null) then [.[] | select(.source_project_id == $sourceProjectId)] else error("missing or invalid source project identity") end')
```

Require every command to exit successfully and `SOURCE_PROJECT_ID` to be nonempty. If a candidate lacks a source project ID, stop instead of treating it as no request.

A successful empty result means no request exists. If the query exits nonzero, stop and report the lookup error; never treat an API, network, or authentication error as an empty result. If multiple open requests exist for the branch, stop and report their URLs. If the current source SHA is already merged into `main` and an open request for that same SHA also exists, stop and report both URLs; do not create or merge a duplicate. If no open request exists and a merged request's source SHA equals the current `git rev-parse HEAD`, verify its target: when it targets `main`, report its URL and merge SHA and finish without another merge; otherwise stop and report its URL and actual target. If a merged request has an older source SHA, create a new request for the current branch head; never try to retarget the merged request. If a request for the current head is closed without merging, stop and report its URL and state.

For an open request, inspect its URL, target branch, head/source repository, head SHA, review state, checks, and merge state. Retarget it to `main` if needed, then update its title and body. Every new request targets `main`. If creation reports an error, query again before retrying so a request created despite an ambiguous response is not duplicated.

## Build the body

Follow [references/pr-body-template.md](../references/pr-body-template.md): invoke installed Matt `pr` to draft the body from the exact accepted scope, executed before/after evidence, checks, reviewed revision, and any declared gaps. Step 7's incomplete requirements block release; do not present them as deferred completion.

## Title format

`v<NEW_VERSION> <type>: <one-line summary>`

Where `<type>` is from conventional commits (`feat`, `fix`, `chore`, etc.) and matches the dominant commit type on the branch.

If `NEW_VERSION` is empty (user opted out of versioning), drop the `v<NEW_VERSION>` prefix.

Example: `v1.4.0 feat: add OAuth login flow`

## Create

Use a real file-writing tool to save the exact reviewed Matt `pr` body as UTF-8 at a temporary absolute path. Set `PR_BODY_FILE` to that path, inspect the file, and retain its literal newlines. Pass the file to the CLI; never put the body through a shell heredoc, substitution, or interpolated argument. Before each create or update command, require `PR_BODY_FILE` to be set to a readable nonempty file.

**GitHub:**

```bash
: "${PR_BODY_FILE:?set absolute path to reviewed PR body file}"
test -r "$PR_BODY_FILE" && test -s "$PR_BODY_FILE" || exit 1
gh pr create --repo "$SOURCE_GH_REPO" --title "$TITLE" --body-file "$PR_BODY_FILE" --base main
```

**GitLab:**

```bash
: "${PR_BODY_FILE:?set absolute path to reviewed PR body file}"
test -r "$PR_BODY_FILE" && test -s "$PR_BODY_FILE" || exit 1
glab mr create --repo "$SOURCE_GLAB_REPO" --title "$TITLE" --description-file "$PR_BODY_FILE" --target-branch main
```

## Retarget and update existing PR/MR

**GitHub:**

```bash
set -euo pipefail
: "${PR_BODY_FILE:?set absolute path to reviewed PR body file}"
test -s "$PR_BODY_FILE"
gh pr edit <number> --repo "$SOURCE_GH_REPO" --base main
gh pr edit <number> --repo "$SOURCE_GH_REPO" --title "$TITLE" --body-file "$PR_BODY_FILE"
```

**GitLab:**

```bash
set -euo pipefail
: "${PR_BODY_FILE:?set absolute path to reviewed PR body file}"
test -s "$PR_BODY_FILE"
glab mr update <iid> --repo "$SOURCE_GLAB_REPO" --target-branch main
glab mr update <iid> --repo "$SOURCE_GLAB_REPO" --title "$TITLE" --description-file "$PR_BODY_FILE"
```

Require every retarget/update command to exit successfully. Query the request again and verify its target is exactly `main`; stop if the query fails or the target is different. Always update both title and body — the version may have moved up since the last `/ship` run.

## Final review and branch-policy gate

If the human expressly requested PR-only, print the request URL and finish after create/update. Otherwise, run both reviewers from steps 8 and 9 again against the final request diff after steps 10–13 have completed. Record the reviewed head SHA only after those reviews. If a review finds P0 issues, follow step 8; do not merge.

Before branch-policy checks, query the request and review state. After policy and merge-method checks, repeat the target/head check immediately before the merge command.

Check that `main` is unprotected before attempting a programmatic merge. A protected or unverifiable target stays open for a human to merge under repository policy.

**GitHub:**

```bash
gh api --hostname "$SOURCE_HOST" "repos/$SOURCE_REPO/branches/main" --jq .protected
```

Continue only when the command succeeds and prints `false`. A protected branch may require a review gate or merge queue; do not enqueue it.

**GitLab:**

```bash
set -euo pipefail
MAIN_BRANCH_JSON=$(glab api --hostname "$SOURCE_HOST" "projects/$SOURCE_PROJECT_ENCODED/repository/branches/main")
printf '%s\n' "$MAIN_BRANCH_JSON" | jq -e '.protected == false'
```

Continue only when the command succeeds. A protected branch or failed policy lookup leaves the request open. Also confirm that no merge train is required. Never use administrative bypass, enable auto-merge, or enqueue a request.

## Merge immediately when eligible

Capture the final reviewed SHA as `$REVIEWED_SHA` after the reviews and policy checks. Use the SHA-bound command:

**GitHub:**

```bash
gh repo view "$SOURCE_GH_REPO" --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed
```

Choose an allowed `MERGE_METHOD`, preferring `merge`, then `squash`, then `rebase`. Stop if repository settings cannot be read or no method is enabled.

Immediately before the merge call, query the request again. Require the source repository to match `origin`, target `main`, required human reviews approved, required checks passed, and request head SHA equal to both the latest reviewed SHA and `git rev-parse HEAD`. If a query fails, the head or target changed, a required gate is pending, or direct immediate merge cannot be confirmed, leave the request open and report its URL plus the exact gate.

Run the required-check query, final request query, and merge call in one sequential shell action. Require the source repository to match `origin`, target `main`, required human reviews approved, required checks passed, and request head SHA equal to both the latest reviewed SHA and `git rev-parse HEAD`. If any query fails, the head or target changed, or a required gate is pending, leave the request open. The merge APIs bind the source SHA but not the target branch; if another actor is actively retargeting or editing the request, leave it open for a human to merge. Any target change after final review requires rerunning both reviewers.

**GitHub:**

```bash
set -euo pipefail
LOCAL_HEAD_SHA=$(git rev-parse HEAD)
test "$REVIEWED_SHA" = "$LOCAL_HEAD_SHA"
CHECK_STATUS=0
CHECK_OUTPUT=$(gh pr checks <number> --repo "$SOURCE_GH_REPO" --required 2>&1) || CHECK_STATUS=$?
if [ "$CHECK_STATUS" -ne 0 ]; then
  if [ "$CHECK_OUTPUT" = "no checks reported on the '$BRANCH' branch" ]; then
    CHECK_PR_JSON=$(gh pr view <number> --repo "$SOURCE_GH_REPO" --json statusCheckRollup)
    printf '%s\n' "$CHECK_PR_JSON" | jq -e '.statusCheckRollup | type == "array" and length == 0' >/dev/null
  else
    printf '%s\n' "$CHECK_OUTPUT" >&2
    exit "$CHECK_STATUS"
  fi
fi
PR_JSON=$(gh pr view <number> --repo "$SOURCE_GH_REPO" --json url,baseRefName,headRefOid,headRepository,headRepositoryOwner,reviewDecision,statusCheckRollup,updatedAt)
printf '%s\n' "$PR_JSON" | jq -e --arg sourceRepo "$SOURCE_REPO_LOWER" --arg reviewedSha "$REVIEWED_SHA" --arg localHeadSha "$LOCAL_HEAD_SHA" 'type == "object" and .baseRefName == "main" and .headRefOid == $reviewedSha and .headRefOid == $localHeadSha and (.headRepositoryOwner.login | type) == "string" and (.headRepositoryOwner.login | length) > 0 and (.headRepository.name | type) == "string" and (.headRepository.name | length) > 0 and ((.headRepositoryOwner.login + "/" + .headRepository.name) | ascii_downcase) == $sourceRepo and (.reviewDecision == null or .reviewDecision == "" or .reviewDecision == "APPROVED")'
test "$LOCAL_HEAD_SHA" = "$(git rev-parse HEAD)"
gh api --hostname "$SOURCE_HOST" --method PUT "repos/$SOURCE_REPO/pulls/<number>/merge" -F sha="$REVIEWED_SHA" -F merge_method="$MERGE_METHOD"
```

This synchronous direct-merge endpoint does not support merge queues. If direct merge is unavailable or queue policy is required, it fails instead of enqueueing; reread request state and report the gate.

**GitLab:**

```bash
set -euo pipefail
LOCAL_HEAD_SHA=$(git rev-parse HEAD)
test "$REVIEWED_SHA" = "$LOCAL_HEAD_SHA"
MR_JSON=$(glab mr view <iid> --repo "$SOURCE_GLAB_REPO" --output json)
printf '%s\n' "$MR_JSON" | jq -e --argjson sourceProjectId "$SOURCE_PROJECT_ID" --arg reviewedSha "$REVIEWED_SHA" --arg localHeadSha "$LOCAL_HEAD_SHA" 'type == "object" and .state == "opened" and .target_branch == "main" and .source_project_id == $sourceProjectId and .sha == $reviewedSha and .sha == $localHeadSha and .detailed_merge_status == "mergeable" and (.merge_when_pipeline_succeeds != true)'
test "$LOCAL_HEAD_SHA" = "$(git rev-parse HEAD)"
glab mr merge <iid> --repo "$SOURCE_GLAB_REPO" --auto-merge=false --sha "$REVIEWED_SHA" --yes
```

The final GitLab query requires the source project to match `origin`, target `main`, source SHA to match the reviewed/local head, required approvals and checks to pass (`detailed_merge_status == "mergeable"`), and no pending auto-merge. Run the view and merge calls in one sequential shell action; stop if the target or source head changed or a merge train is required.

Do not bypass branch policy. Do not request pending auto-merge or merge-queue behavior. If the command reports a queue, changed head, or unmet gate, read request metadata again before reporting; never infer merge status from the command's exit code alone.

After any merge command response, read request metadata again and report the state and target. Only report a successful ship when state is merged and target is still `main`; if target differs, report the actual target and do not describe it as shipped. If the request remains open, include the exact gate:

**GitHub:**

```bash
set -euo pipefail
gh pr view <number> --repo "$SOURCE_GH_REPO" --json url,state,baseRefName,mergedAt,mergeCommit -q '[.url, .state, .baseRefName, .mergedAt, .mergeCommit.oid] | @tsv'
```

**GitLab:**

```bash
set -euo pipefail
POST_MR_JSON=$(glab mr view <iid> --repo "$SOURCE_GLAB_REPO" --output json)
printf '%s\n' "$POST_MR_JSON" | jq -e 'type == "object" and (.web_url | type == "string") and (.state | type == "string") and (.target_branch | type == "string")' >/dev/null
printf '%s\n' "$POST_MR_JSON" | jq -r '[.web_url, .state, .target_branch, .merged_at, .merge_commit_sha] | @tsv'
```

Require the query to exit successfully and return valid request metadata. If it fails or returns invalid/empty data, report the merge status as unverified; do not infer that the merge failed or succeeded.

## Output

Always print the PR/MR URL. If merged, also print the merge result and merge SHA. If not merged, print the exact gate that remains. For an explicit PR-only request, print the URL after the request is created or updated.
