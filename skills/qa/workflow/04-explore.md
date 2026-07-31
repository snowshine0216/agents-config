# Phase 4: Explore

Walk the priority list from phase 3. For each route/flow, navigate + interact + capture.

## Per-route checklist

For each URL on the list:

### 1. Navigate

```
mcp__claude-in-chrome__navigate({tabId: <id>, url: "<URL>"})
```

Wait for the page to settle (check for loading spinners, skeleton screens).

### 2. Clear + monitor console

```
mcp__claude-in-chrome__read_console_messages({tabId: <id>, since: "navigation"})
```

Any error / warning → log as a bug candidate. Console errors are P0 by default. Console warnings are P1.

Use the `pattern` parameter to filter noisy logs:
```
mcp__claude-in-chrome__read_console_messages({tabId: <id>, pattern: "(error|warn|fail|exception)"})
```

### 3. Visual check

Read the page:

```
mcp__claude-in-chrome__read_page({tabId: <id>})
```

Verify:
- Page actually rendered (not blank, not just a loading spinner)
- Headers / nav consistent with other pages
- No obvious layout breakage (overlapping elements, off-screen content, broken images)
- Text content present and readable

### 4. Network check

```
mcp__claude-in-chrome__read_network_requests({tabId: <id>, since: "navigation"})
```

Look for:
- 4xx / 5xx responses
- Failed requests (CORS, refused, timeout)
- Slow requests (> 3s for non-streaming)
- Requests to wrong domains (typo in API URL)

### 5. Interact with primary elements

Find and interact with the page's main interactive elements:

```
mcp__claude-in-chrome__find({tabId: <id>, query: "primary buttons and links"})
```

For each:
- Click it (if not destructive — DON'T click "Delete" or "Cancel subscription" without explicit user permission)
- Re-read the page to see what changed
- Capture console + network messages from the action

### 6. Forms

If the page has a form:

```
mcp__claude-in-chrome__form_input({tabId: <id>, fields: [...]})
```

Test:
- **Happy path**: valid input → success
- **Invalid input**: malformed email, too-short password, special characters → does the validation message appear?
- **Empty submission**: does it block / show "required" errors?
- **Submit twice rapidly**: does it double-submit, or debounce?

DON'T test forms that send real money, send real emails, or trigger external side effects (Stripe charges, SMS to real numbers). Use sandbox / test cards if available.

### 7. Responsive check (Standard+ tier)

```
mcp__claude-in-chrome__resize_window({tabId: <id>, width: 375, height: 667})  # mobile
```

Re-check the page. Mobile-specific bugs (overflow, hidden CTAs, broken nav) get logged.

Reset to desktop after: `resize_window({width: 1280, height: 800})`.

## Don't trigger dialogs

`alert()`, `confirm()`, `prompt()` block the browser MCP. If you must interact with a button that might trigger one:

1. Warn user first
2. OR pre-dismiss via:
   ```
   mcp__claude-in-chrome__javascript_tool({tabId: <id>, code: "window.alert = ()=>{}; window.confirm=()=>true; window.prompt=()=>'';"})
   ```

## Collect findings

For each bug candidate, capture:
- URL
- Reproduction steps (clicks, inputs, in order)
- Expected vs actual
- Console excerpt (if relevant)
- Network response (if relevant)
- Screenshot (if visual issue) — use `gif_creator` to record

Move to [05-document.md](05-document.md) to format these properly.
