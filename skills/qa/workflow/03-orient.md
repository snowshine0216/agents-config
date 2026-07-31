# Phase 3: Orient

Build a mental map of the app before clicking around.

## Diff-aware mode (feature branch context)

If invoked from a git repo on a feature branch, derive the test scope from the diff. See [references/diff-aware-mode.md](../references/diff-aware-mode.md) for the full mapping.

Quick version:

```bash
git diff <base>...HEAD --name-only
```

For each changed file:
- `pages/*.tsx`, `app/**/page.tsx` (Next.js), `src/views/*.vue`, `app/views/*.html.erb` (Rails) → derive the URL route
- `components/<X>.tsx` → find pages that import `<X>`, add their routes
- `api/*`, `routes/*`, `controllers/*` → these are backend endpoints; test the pages that call them
- CSS files → harder to map; include adjacent pages

Compile a list of **changed routes** = the priority test targets.

If no diff context (URL provided directly, no git context), skip this and do a generic orient.

## Generic orient

Read the page, identify navigation:

```
mcp__claude-in-chrome__read_page({tabId: <id>})
```

Extract:
- Top nav links
- Sidebar links
- Footer links
- Hero CTAs

Order by visual prominence (top + center > bottom + side).

## Read framework hints

Open browser console + check for clues:

```
mcp__claude-in-chrome__javascript_tool({tabId: <id>, code: "JSON.stringify({nextData: !!window.__NEXT_DATA__, react: !!window.React, vue: !!window.Vue, ssr: document.documentElement.dataset})"})
```

Check `package.json` (if on a local dev URL with repo access) for framework hint. Pull framework-specific guidance from [references/framework-guidance.md](../references/framework-guidance.md).

## Output: priority list

Produce an ordered list of N pages/flows to test, biased by:
- Changed routes from diff (TOP priority)
- Critical user paths (signup, login, checkout, save, submit) if discoverable
- Visible nav items in order

Stop list at:
- 10 for Quick tier
- 25 for Standard
- All discovered for Exhaustive

Continue to [04-explore.md](04-explore.md).
