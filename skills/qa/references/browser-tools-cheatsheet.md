# Playwright CLI QA Cheatsheet

Read and use the `playwright` skill first. Its CLI reference is authoritative; this file only maps QA activities to documented commands.

## Session setup

Complete [Phase 1](../workflow/01-setup.md) from the target repository root. It prints a unique task-local `<qa-runner-path>`. Substitute that exact literal path in every command below. Each invocation re-resolves prerequisites, the Playwright wrapper, the isolated named session, and the run-specific evidence directory, so commands remain valid across separate terminal calls.

## Visual verification

| QA task | Command |
|---|---|
| Open a headed browser | `"<qa-runner-path>" open "<resolved URL>" --headed` |
| Inspect accessible page structure | `"<qa-runner-path>" snapshot` |
| Capture the current viewport | `"<qa-runner-path>" screenshot` |
| Test desktop layout | `"<qa-runner-path>" resize 1280 800` |
| Test mobile layout | `"<qa-runner-path>" resize 390 844` |
| Inspect warnings and errors | `"<qa-runner-path>" console warning` |
| Inspect requests | `"<qa-runner-path>" network` |
| Record a complex reproduction | `"<qa-runner-path>" tracing-start` then `"<qa-runner-path>" tracing-stop` |

After every screenshot command, run `"<qa-runner-path>" --qa-evidence-dir`. Resolve any relative artifact path under that absolute directory, open the image with the runtime's local-image viewer, and record concrete observations. Capturing a file without inspecting its pixels is not visual verification.

## Interaction verification

Always run `snapshot` immediately before using refs. Replace `eX` only with a ref from that snapshot, then re-snapshot after navigation or significant UI changes.

| QA task | Command |
|---|---|
| Activate a control | `"<qa-runner-path>" click eX` |
| Fill a non-secret field | `"<qa-runner-path>" fill eX "value"` |
| Type into the focused element | `"<qa-runner-path>" type "value"` |
| Keyboard action | `"<qa-runner-path>" press Enter` |
| Select an option | `"<qa-runner-path>" select eX "value"` |
| Toggle a checkbox | `"<qa-runner-path>" check eX` or `"<qa-runner-path>" uncheck eX` |
| Upload a safe fixture | `"<qa-runner-path>" upload "/absolute/path/to/fixture.ext"` |
| Accept or dismiss a dialog | `"<qa-runner-path>" dialog-accept` or `"<qa-runner-path>" dialog-dismiss` |

Enter passwords, tokens, and recovery codes manually in the headed browser; never pass secrets as CLI arguments.

## Standard QA loop

```bash
"<qa-runner-path>" open "<resolved route URL>" --headed
"<qa-runner-path>" snapshot
"<qa-runner-path>" screenshot
# replace eX with a ref from the snapshot
"<qa-runner-path>" click eX
"<qa-runner-path>" snapshot
"<qa-runner-path>" console warning
"<qa-runner-path>" network
"<qa-runner-path>" screenshot
```

Replace URL and ref placeholders before running the block. Open and inspect both screenshots. Record the final screenshot as positive evidence even when the flow succeeds; for a failure, also record the exact steps and capture a trace when useful.

## Guardrails

- Never replace snapshot refs with CSS selectors or invented refs.
- Never reuse refs after navigation or significant DOM changes.
- Never use undocumented flags; run `"<qa-runner-path>" --help` when uncertain.
- Never run QA terminal commands outside the repository root.
- Never perform destructive or externally consequential actions without explicit authority.
- Never ignore console or network failures that correlate with a reproduction.
- Keep evidence under `output/playwright/`.
