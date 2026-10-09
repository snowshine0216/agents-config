# Step 2: Distribution pipeline check

Only relevant if `SCOPE_NEW_BINARY=true` from step 1.

If the diff adds a new standalone artifact (CLI binary, library package, tool) — not a web service with existing deployment — verify a distribution pipeline exists.

## Detection

```bash
# Look for release workflow
ls .github/workflows/ 2>/dev/null | grep -iE 'release|publish|dist'
grep -qE 'release|publish|deploy' .gitlab-ci.yml 2>/dev/null && echo "GITLAB_CI_RELEASE"
```

## Decision

**If no release pipeline exists and a new artifact was added**, use AskUserQuestion:

> "This PR adds a new binary/tool but there's no CI/CD pipeline to build and publish it. Users won't be able to download the artifact after merge."

Options:
- A) Add a release workflow now (GitHub Actions or GitLab CI based on platform)
- B) Defer — add to TODOS.md
- C) Not needed — internal/web-only, existing deployment covers it

Acting on the choice:
- A → ordinary non-stage only: capture a fresh reviewed repository-state digest, require
  `guard --boundary commit`, then write the workflow file (`.github/workflows/release.yml` or
  `.gitlab-ci.yml` section). Include a build matrix and return through tests/review before shipping.
- B → ordinary non-stage only: capture a fresh reviewed repository-state digest, require
  `guard --boundary commit`, then append one owned TODO entry and return through tests/review.
- C → continue shipping silently.

For staged work, A or B requires an approved ownership amendment and the staged mutation route;
this step performs no ad hoc file write.

**If release pipeline exists**: continue silently.

**If `SCOPE_NEW_BINARY=false`**: skip this step.

Continue to [03-merge-base.md](03-merge-base.md).
