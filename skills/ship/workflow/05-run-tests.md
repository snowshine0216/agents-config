# Step 5: Run tests

Detect the test command via [references/test-framework-detection.md](../references/test-framework-detection.md), then run it.

## Docs-only fast path

When step 1 set `SCOPE_DOCS_ONLY=true`, skip the repository's full application
test suite. Documentation-only changes cannot alter runtime behavior, and a full
suite adds latency without increasing confidence in the changed surface.

Run lightweight validation instead:

```bash
git diff --check
```

If the repository exposes a documentation-specific validator, link checker, or
formatter for the modified file type, run that focused command too. Do not
bootstrap new documentation tooling during shipping. A failure in either
lightweight check blocks shipping; otherwise record `Docs-only validation:
passed` for the PR body and continue to
[06-coverage-audit.md](06-coverage-audit.md).

The fast path applies only when every changed file satisfied step 1's
`SCOPE_DOCS_ONLY` predicate. A mixed code-and-documentation diff follows the full
test path below.

## Common commands by language

| Stack | Command |
|-------|---------|
| Node (Vitest / Jest / Mocha) | `npm test` (or `pnpm test` / `yarn test`) |
| Python (pytest) | `pytest` |
| Go | `go test ./...` |
| Rust | `cargo test` |
| Ruby (RSpec) | `bundle exec rspec` |
| Ruby (minitest) | `bundle exec rake test` |
| Java (Maven) | `mvn test` |
| Java (Gradle) | `./gradlew test` |
| Elixir | `mix test` |

## Run

Stream the command output. Capture stdout + stderr.

## Pass / Fail decision tree

**All tests pass** → continue to [06-coverage-audit.md](06-coverage-audit.md).

**Tests fail** → go to failure triage below.

## Failure triage

See [references/failure-triage.md](../references/failure-triage.md) for the full classification rules.

Quick summary:

1. **Classify each failure** as in-branch (caused by your changes) or pre-existing (was already failing on the base).
2. **In-branch failures BLOCK shipping**. Stop:
   > "N test(s) failed due to changes in this branch: <list>. Fix them, then re-run `/ship`."
3. **Pre-existing failures** get noted in the PR body but don't block. Add a "Test Notes" line:
   > "K pre-existing failure(s) unchanged: <list>"

## How to classify

For each failing test:

```bash
# Check if same test fails on the base branch
git stash
git checkout <base>
<test command for just that test>
git checkout -
git stash pop
```

If same test fails on `<base>` → pre-existing. If passes on `<base>` → in-branch.

Batch this if there are many: run the full suite on `<base>` once, compare failure sets.

Continue to [06-coverage-audit.md](06-coverage-audit.md) only if no in-branch failures remain.
