# Step 4: Test framework bootstrap

Skip this entire step if the repo already has a test framework. Detect via [references/test-framework-detection.md](../references/test-framework-detection.md).

If a framework is detected, staged shipping continues to [10-version-bump.md](10-version-bump.md); ordinary non-stage shipping continues to [05-run-tests.md](05-run-tests.md).

## When no framework exists

The repo has zero tests. Don't ship code without tests. Bootstrap one.

### B1. Confirm with user

```
AskUserQuestion:
"This repo has no test framework. Adding one will let /ship verify changes before they land."
- A) Add a test framework now (recommended)
- B) Skip — ship without tests this time
```

“Ship without tests” only applies to ordinary non-stage shipping. In staged workflows, this waiver is unavailable; closure remains blocked until the active packet's required test evidence is complete and passing.

For ordinary non-stage shipping, if B, jump to step 5 (which will skip silently).

For staged shipping, bootstrap only files named by the packet-owned paths. Missing ownership blocks for an approved amendment; it never authorizes adding generic CI or configuration files.

### B2. Detect language and pick framework

| Language | Default choice |
|----------|----------------|
| TypeScript / JavaScript (Node) | Vitest |
| TypeScript / JavaScript (browser) | Vitest |
| Python | pytest |
| Go | built-in `go test` |
| Rust | built-in `cargo test` |
| Ruby on Rails | RSpec or minitest (use what `Gemfile` shows) |
| Java | JUnit 5 + Maven/Gradle |
| Elixir | ExUnit (built-in) |

### B3. Install

Run the install command for the chosen framework. Example for Vitest:

```bash
npm install --save-dev vitest @vitest/ui
```

Add scripts to `package.json`:
```json
"scripts": {
  "test": "vitest run",
  "test:watch": "vitest"
}
```

### B4. First real test

Don't write a dummy `1 + 1 === 2` test. Pick one real function from the diff and write a test for it. Even a tiny pure function will do. The test must:
- Import from actual source
- Assert real behavior
- Run via the standard command

### B5. Verify

```bash
npm test  # or pytest / go test / cargo test
```

Must pass. If it fails, fix the test (not the source).

### B6. CI/CD pipeline

Add `.github/workflows/test.yml` (or GitLab CI equivalent) to run tests on every PR:

```yaml
name: test
on:
  push:
    branches: [main]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm test
```

Adjust for the chosen language.

### B7. Create TESTING.md

Brief doc: how to run tests, where they live, what's covered, what's not yet.

### B8. Commit bootstrap as a separate commit

Immediately before staging, require the writer-lease `guard --boundary commit` with a fresh
reviewed repository-state digest. After staging, review the exact index, capture a new state digest,
and require the same guard again immediately before commit. A nonzero guard stops mutation.

```bash
git add package.json package-lock.json vitest.config.ts <test-file> .github/workflows/test.yml TESTING.md
git commit -m "chore: bootstrap test framework"
```

This commit goes BEFORE the feature commits in the PR, so it stays bisectable.

Staged shipping continues to [10-version-bump.md](10-version-bump.md). Ordinary non-stage shipping continues to [05-run-tests.md](05-run-tests.md).
