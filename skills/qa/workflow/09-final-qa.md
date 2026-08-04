# Phase 9: Final QA

After fixes, re-run the complete Playwright visual and interaction pass to prove that fixes held and did not create adjacent regressions.

## Re-run fixed scenarios

For every fixed bug, replay the original ref-driven steps, capture a fresh screenshot, and check console and network output. A reproduced bug returns to phase 7. For an all-clean run, replay every recorded primary flow and retain its success screenshot.

## Check adjacent pages

For each affected route, visit the previous and next navigation destinations plus the home page. Snapshot, interact with the primary control, and capture screenshots at the relevant desktop and mobile viewports.

## Run automated tests

Run the repository's complete test command with the terminal working directory set to the repository root, including all regression tests added in phase 8. Any new failure blocks completion and returns to the fix loop.

## Compute final health

Apply [references/health-score-rubric.md](../references/health-score-rubric.md), compare initial and final health, and investigate any decrease before reporting. If the initial pass found no bugs, skip only the fix and regression-test phases; still complete this final visual and interaction evidence pass before phase 10.

Continue to [10-report.md](10-report.md).
