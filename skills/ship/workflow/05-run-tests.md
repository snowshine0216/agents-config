# Step 5: Run tests

Detect the test command via [references/test-framework-detection.md](../references/test-framework-detection.md), then run it.

For staged work, run the active packet's literal named tests against the packet-owned paths and hunks. Record discovered, executed, passed, and skipped identities; an umbrella full-suite run may supplement but never replace them.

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

### Staged baseline

Resolve and record the approved base revision and the exact candidate head. Run the same named test in a separate temporary worktree at that resolved base. Keep the current worktree and foreign work untouched. Compare literal test identities and outputs, then remove only the recorded temporary worktree after validating that its path is the one created for this comparison. Retain the exact base and head identities in the test notes.

### Ordinary non-stage baseline

Resolve and record the base revision selected in step 3 and the exact candidate head. Use the same separate temporary worktree procedure at the resolved base, preserving the current worktree exactly as it is. Run each failing test there, or batch the full suite there when many tests failed. Compare the exact failure identities, then remove only the recorded temporary worktree after validating its path. Retain the exact base and head identities in the test notes.

If the same test fails in the temporary base worktree, classify it as pre-existing. If it passes there, classify it as in-branch.

Continue to [06-coverage-audit.md](06-coverage-audit.md) only if no in-branch failures remain.
