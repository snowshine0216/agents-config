# Phase 4: Explore

Walk the priority list from phase 3. Every changed route or flow must receive both a visual pass and an interaction pass.

## Per-route visual pass

```bash
"<qa-runner-path>" open "<resolved route URL>" --headed
"<qa-runner-path>" resize 1280 800
"<qa-runner-path>" snapshot
"<qa-runner-path>" screenshot
"<qa-runner-path>" console warning
"<qa-runner-path>" network
```

Check rendered content, hierarchy, typography, overlap, clipping, broken assets, loading states, console errors, and failed or unexpectedly slow requests.

Replace `<qa-runner-path>` and `<resolved route URL>` before running the block. Resolve relative screenshot paths under the directory printed by `"<qa-runner-path>" --qa-evidence-dir`, then open and inspect the image with the runtime's local-image viewer. Record its absolute path and concrete observations before counting the viewport as visually tested.

For Standard and Exhaustive tiers, repeat at a representative mobile viewport:

```bash
"<qa-runner-path>" resize 390 844
"<qa-runner-path>" reload
"<qa-runner-path>" snapshot
"<qa-runner-path>" screenshot
```

Restore the desktop viewport before continuing unless the flow is specifically mobile.

## Per-route interaction pass

1. Snapshot immediately before each interaction sequence.
2. Use only refs from the latest snapshot for clicks, fills, checks, selections, uploads, and keyboard actions.
3. Re-snapshot after navigation or significant UI changes such as opening a menu or modal.
4. Capture and visually inspect a screenshot after every successful primary flow; capture a screenshot or trace for unexpected behavior.
5. Inspect console and network output after reproducing a failure.

Exercise every changed primary flow. For forms, test valid input, invalid input, empty submission, and duplicate submission when safe. Verify loading, success, error, modal, navigation, focus, and keyboard states introduced by the change.

Record each successful flow with its route, viewport, steps, and artifact path. An all-clean pass still requires this positive interaction evidence; absence of bugs is not proof that the flow was exercised.

Do not perform destructive actions, charge money, send real messages, or trigger other external side effects without explicit authority. Use sandbox data where available. Handle browser dialogs with `dialog-accept` or `dialog-dismiss` only when the action itself is authorized.

## Collect findings

For every bug candidate capture:

- URL and viewport.
- Exact ref-driven reproduction steps and input values, excluding secrets.
- Expected and actual behavior.
- Console or network evidence when relevant.
- Screenshot or trace path under `output/playwright/`.

Move to [05-document.md](05-document.md).
