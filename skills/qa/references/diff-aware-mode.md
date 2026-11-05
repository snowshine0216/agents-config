# Diff-aware mode

Derive the test scope from the git diff when invoked on a feature branch without a URL.

## Activation

Activate diff-aware mode when:

- Current directory is a git repo (`git rev-parse --is-inside-work-tree` succeeds)
- Current branch is not the repository's configured base branch
- User didn't provide an explicit URL → use auto-detect (localhost, etc.)

If user provided a URL but is on a feature branch, do BOTH:
- Test the given URL
- Bias the test order toward routes touched in the diff

## Mapping files → routes

### Next.js (App Router)

| File path | Route |
|-----------|-------|
| `app/page.tsx` | `/` |
| `app/<segment>/page.tsx` | `/<segment>` |
| `app/<segment>/[id]/page.tsx` | `/<segment>/<test-id>` (need a real ID, fetch one from API or list page first) |
| `app/(group)/<segment>/page.tsx` | `/<segment>` (group is invisible) |
| `app/api/<segment>/route.ts` | not a UI route, but find pages that fetch it |

### Next.js (Pages Router)

| File path | Route |
|-----------|-------|
| `pages/index.tsx` | `/` |
| `pages/<segment>.tsx` | `/<segment>` |
| `pages/<segment>/[id].tsx` | `/<segment>/<test-id>` |
| `pages/api/<...>` | not UI, but find consumers |

### React / Vue / Svelte SPAs

Look at the router config (`react-router` `<Route>` declarations, Vue Router `routes`, SvelteKit `+page.svelte` files). Match changed component files to consumed routes.

### Rails

| File path | Route |
|-----------|-------|
| `app/views/<controller>/<action>.html.erb` | check `config/routes.rb` for the mapping |
| `app/controllers/<X>_controller.rb` | same — find routes |
| `app/javascript/**` (Stimulus / Turbo) | find views that import it |

### Django

| File path | Route |
|-----------|-------|
| `<app>/templates/<name>.html` | check `<app>/urls.py` |
| `<app>/views.py` changes | check `<app>/urls.py` |

### Generic SPA with backend

| File path | Route |
|-----------|-------|
| `src/pages/*` | usually direct route mapping |
| `src/components/<X>` | grep for `import .*<X>` across `pages/`, add those routes |
| Backend routes / controllers | find UI page that calls them via API trace |

## What to do with shared / unmapped files

| Change | Action |
|--------|--------|
| Shared component used in 10+ pages | test the top-5 most-prominent routes that use it |
| Global CSS / theme | smoke-test home + nav + a representative page from each top-level section |
| Build config / package.json deps | smoke-test home + one page per major nav section |
| Server config / middleware | test pages that exercise the affected middleware path (auth, CORS, headers) |
| Migration / schema change | test pages that read/write the changed table |

## Empty diff or backend-only

If no UI files changed but the diff is backend only, **do not skip**. Backend changes affect app behavior. Fall back to Quick mode — test home + top-5 nav targets to verify the app still works.

The user invoked `/qa` because they want browser-based verification. Never substitute unit tests for browser testing.

## Output

A ranked list of routes:
1. **Changed routes** (directly mapped from changed files)
2. **Adjacent routes** (importers of changed components)
3. **Smoke routes** (home + nav targets, if diff is generic)

Pass this to phase 4 (Explore) as the priority order.
