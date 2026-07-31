# Phase 1: Setup

## Load browser tools

These tools are deferred. Call ToolSearch to make them callable:

```
ToolSearch({
  query: "select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__tabs_create_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__read_page,mcp__claude-in-chrome__find,mcp__claude-in-chrome__form_input,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__read_console_messages,mcp__claude-in-chrome__read_network_requests",
  max_results: 9
})
```

Load `gif_creator` additionally if you expect to record a multi-step interaction.

## Check existing tabs

```
mcp__claude-in-chrome__tabs_context_mcp({})
```

This returns the user's current Chrome tabs. Use it to:
- Avoid creating a duplicate tab on a URL the user already has open
- Find an authenticated session you can reuse instead of asking the user to log in again

**Never reuse a tab from a previous session without confirming.** Tab IDs are per-session.

## Determine the test URL

Priority order:

1. **User provided URL** — use it directly.
2. **Local dev server running** — check `localhost:3000`, `localhost:5173`, `localhost:8000`, `localhost:8080`. If any returns 200, ask user which.
3. **Recent deploy URL** in CHANGELOG, README, or .env.example — extract and confirm with user.
4. **No URL discoverable** — ask:

```
AskUserQuestion:
"Which URL should I QA?"
- A) http://localhost:3000 (or detected port)
- B) The staging URL — please provide
- C) The production URL — please provide
```

## Create the tab

```
mcp__claude-in-chrome__tabs_create_mcp({url: "<test URL>"})
```

Cache the tab ID — every subsequent browser tool call needs it.

## Pick the tier

If the user said "qa quick" / "qa standard" / "qa exhaustive", honor it. Otherwise ask:

```
AskUserQuestion:
"Which tier?"
- A) Standard — critical + high + medium severity (recommended)
- B) Quick — critical + high only (faster)
- C) Exhaustive — all severities incl. cosmetic
```

Default to Standard if no answer.

## Set up state file

For the report at the end, track findings in memory (no file needed — use the agent context). Structure:

```
{
  url: "...",
  tier: "standard",
  baseline_health: null,  // filled by phase 9 after fixes
  initial_health: null,   // filled by phase 4 after first pass
  bugs: [],               // { id, severity, title, repro, fix_commit? }
  start_time: ISO,
  end_time: ISO,
}
```

Continue to [02-authenticate.md](02-authenticate.md).
