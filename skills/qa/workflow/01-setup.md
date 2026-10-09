# Phase 1: Setup

## Install the task-local QA runner

Read and use the required `playwright` sub-skill. Run every QA terminal call with the target repository root as its working directory.

Copy the bundled runner beside the evidence directory so every later terminal call can re-resolve the Playwright wrapper, named session, repository root, and artifact location independently:

```bash
mkdir -p output/playwright
qa_run_dir="$(mktemp -d output/playwright/qa-run-XXXXXX)"
install -m 700 "<absolute qa skill path>/scripts/qa_playwright.sh" "$qa_run_dir/qa-cli"
printf 'QA runner: %s/qa-cli\n' "$qa_run_dir"
"$qa_run_dir/qa-cli" --help
"$qa_run_dir/qa-cli" --qa-evidence-dir
```

Replace `<absolute qa skill path>` with the directory containing the loaded QA `SKILL.md` before running the block. If the runner exits nonzero, stop and follow its prerequisite message; do not switch browser drivers.

Record the printed runner and absolute evidence paths. Substitute the exact runner path for `<qa-runner-path>` in every later command. The unique runner directory prevents concurrent runs, worktrees, branches, and clones from sharing browser state or stale evidence. The runner also rejects non-Git working directories and does not depend on shell variables or functions surviving between terminal calls.

## Determine the test URL

Use this priority:

1. Use a URL supplied by the user.
2. Probe likely local ports such as 3000, 4173, 5173, 8000, and 8080 and use the one clearly associated with the current repository.
3. Read a staging or preview URL from repository documentation or deployment output.
4. Ask for the URL only when it cannot be discovered safely.

## Open the application

```bash
"<qa-runner-path>" open "<resolved test URL>" --headed
"<qa-runner-path>" snapshot
"<qa-runner-path>" screenshot
```

Replace `<qa-runner-path>` and `<resolved test URL>` before running the block. Keep the named browser session open through all QA phases.

If Playwright reports a relative screenshot path, resolve it under the absolute directory returned by `"<qa-runner-path>" --qa-evidence-dir`. Open that resolved file with the runtime's local-image viewing capability and record concrete observations. A generated screenshot that was not opened and inspected is not visual verification.

## Pick the tier

Honor Quick, Standard, or Exhaustive when specified. Otherwise default to Standard unless the surrounding context clearly calls for a smoke test or release-grade exhaustive pass.

## Track QA state

Track the URL, tier, start and end time, initial and final health, and bugs with severity, reproduction steps, evidence paths, status, and fix commit. Also track a successfully inspected visual artifact for every tested viewport and a successful interaction artifact for every primary flow, including all-clean runs.

Continue to [02-authenticate.md](02-authenticate.md).
