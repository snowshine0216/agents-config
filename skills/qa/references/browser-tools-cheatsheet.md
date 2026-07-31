# Browser Tools Cheatsheet

Quick reference for the `mcp__claude-in-chrome__*` MCP tools used by `/qa`.

## Loading the tools

All these tools are deferred. Load with ToolSearch before first use:

```
ToolSearch({
  query: "select:mcp__claude-in-chrome__<name1>,mcp__claude-in-chrome__<name2>,...",
  max_results: <count>
})
```

You can load them all at once during phase 1 setup, or on-demand.

## Tool catalogue

### Session management

| Tool | Purpose |
|------|---------|
| `tabs_context_mcp` | Get info about user's current Chrome tabs. Call FIRST at session start. |
| `tabs_create_mcp` | Create a new tab. Returns a tab ID for subsequent calls. |
| `tabs_close_mcp` | Close a tab. Optional cleanup; usually leave tabs open for user inspection. |
| `select_browser` / `switch_browser` | Switch between connected Chrome instances (if multiple). |

### Navigation

| Tool | Purpose |
|------|---------|
| `navigate` | Load a URL in a tab. Returns when navigation completes. |
| `resize_window` | Set viewport size for responsive testing. |

### Read state

| Tool | Purpose |
|------|---------|
| `read_page` | Get the rendered text + structure of the current page. |
| `get_page_text` | Plain-text dump of page content (less structured than read_page). |
| `find` | Search the page for elements matching a description. Returns matches with selectors. |
| `read_console_messages` | Get browser console output. Use `pattern` to filter regex. |
| `read_network_requests` | Get network requests since a marker (e.g., `since: "navigation"`). |

### Interact

| Tool | Purpose |
|------|---------|
| `form_input` | Fill form fields via selectors. Batch multiple fields in one call. |
| `javascript_tool` | Run arbitrary JS in the page context. Returns serialized result. Use for: clicks (`document.querySelector('button').click()`), inspecting `window.<state>`, pre-dismissing dialogs. |
| `shortcuts_execute` | Run keyboard shortcuts (Ctrl+S, etc.). |
| `file_upload` | Upload a file via an `<input type="file">`. |

### Evidence

| Tool | Purpose |
|------|---------|
| `gif_creator` | Record a GIF of a multi-step interaction. Capture extra frames before/after for smoothness. Name meaningfully. |
| `upload_image` | Upload an image to a service that needs it (not for capturing). |

### Misc

| Tool | Purpose |
|------|---------|
| `browser_batch` | Run multiple browser commands as one batch (better than sequential when no inter-dependencies). |
| `computer` | Low-level mouse/keyboard control. Last resort when nothing else works. |
| `list_connected_browsers` | Enumerate Chrome instances available to control. |

## Common patterns

### Test a page

```
mcp__claude-in-chrome__navigate({tabId, url})
mcp__claude-in-chrome__read_page({tabId})
mcp__claude-in-chrome__read_console_messages({tabId, since: "navigation", pattern: "(error|warn)"})
mcp__claude-in-chrome__read_network_requests({tabId, since: "navigation"})
```

Run these in a single message — they're independent.

### Fill and submit a form

```
mcp__claude-in-chrome__form_input({tabId, fields: [
  {selector: "input[name='email']", value: "test@example.com"},
  {selector: "input[name='password']", value: "..."}
]})
mcp__claude-in-chrome__javascript_tool({tabId, code: "document.querySelector('form').submit()"})
mcp__claude-in-chrome__read_page({tabId})  // verify result
```

### Pre-dismiss alert/confirm/prompt

```
mcp__claude-in-chrome__javascript_tool({tabId, code: "window.alert=()=>{};window.confirm=()=>true;window.prompt=()=>'';"})
```

Run BEFORE clicking anything that might trigger a dialog. Dialogs block all subsequent tool calls.

### Record a multi-step interaction

```
mcp__claude-in-chrome__gif_creator({tabId, action: "start", name: "login_flow"})
// ... do the steps ...
mcp__claude-in-chrome__gif_creator({tabId, action: "stop"})
```

Capture extra frames at start/end for playback smoothness.

## Anti-patterns

- **Don't reuse tab IDs across sessions.** Always call `tabs_context_mcp` at start.
- **Don't trigger browser modals.** They block the MCP. Use the pre-dismiss trick above.
- **Don't retry the same failing tool call 5x.** After 2–3 failures, stop and ask the user. Common causes: tab closed, navigation in progress, element not yet rendered.
- **Don't ignore console errors.** They're free P0/P1 signals. Surface them in the report even if "nothing else looks wrong."
