# Framework-specific guidance

Quirks and gotchas by framework. Read the section matching the project's stack.

## Next.js

- **Hydration mismatches**: if console shows "Text content does not match server-rendered HTML", it's a hydration bug. Severity P1. Find the server-only or client-only mismatch (often `Date.now()`, `Math.random()`, or `useEffect` for first paint).
- **`use client` boundaries**: client components inside server components are fine; the reverse is not. Check imports if you see "Cannot read properties of undefined" on a hook.
- **Image / Link wrappers**: `next/image` requires width + height (or `fill`). Missing → layout shift. `next/link` doesn't full-page-reload — check that nav state actually changes the URL.
- **Streaming / loading.tsx**: a loading state stuck forever means a Suspense boundary never resolved. Read the source for `<Suspense>` placement.
- **App Router caching**: stale data on a page after a mutation often means `revalidatePath` or `revalidateTag` is missing.

## React (general)

- **`useEffect` infinite loop**: console floods with re-renders. Check `useEffect` deps for unstable references (objects, arrays, inline functions).
- **Stale closures**: a button reports the wrong state. Look for missing deps in `useCallback`/`useMemo`.
- **Key warnings**: `Each child in a list should have a unique "key" prop` is P2 — fix it; downstream bugs likely.

## Vue

- **Reactivity loss**: setting a property on an object after creation doesn't trigger updates. Use `Vue.set` (Vue 2) or proxied reactive (Vue 3).
- **`v-if` vs `v-show`**: `v-if` re-mounts the component (loses state); `v-show` toggles display. Check the right one is used.

## SvelteKit

- **`load` function errors**: a route silently shows error.svelte. Check the network tab for the `__data.json` request status.
- **Stores resetting**: a writable store loses state on navigation if it's defined inside a `+page.svelte` instead of a `.ts` module.

## Rails

- **Turbo Drive vs Turbo Frames**: a form that doesn't update the page often means the response wasn't `turbo_stream` format. Check the controller's `respond_to`.
- **CSRF**: a form submission rejected with 422 → check `<meta name="csrf-token">` is present and the form has `authenticity_token`.
- **Stimulus controllers not loading**: data-controller attribute is wrong, or the JS bundle didn't pick it up. Check the `dataset` and verify the import map.

## Django

- **CSRF**: similar to Rails — POST without the `csrfmiddlewaretoken` returns 403. Check the form template includes `{% csrf_token %}`.
- **Template variable typos**: Django silently renders empty for unknown variables. Add `{% if foo %}` blocks or set `string_if_invalid` in dev settings to surface them.
- **Static files in prod**: `collectstatic` must run; missing assets are common right after deploy.

## WordPress

- **Plugin conflicts**: deactivate plugins one at a time to isolate. Check `/wp-admin` first; the admin area shows different errors than the front.
- **Caching plugins**: a "fix" not showing up often means a CDN / cache plugin is serving stale HTML. Purge cache.
- **AJAX endpoints**: WP AJAX requires the `action` param + proper nonce. Check `/wp-admin/admin-ajax.php` requests in network tab.

## General SPA (Angular, etc.)

- **Lazy-loaded module didn't load**: check network for the chunk request. If 404, build / routing is misconfigured.
- **State management library out of sync**: form data lost on nav, or stale data shown after mutation. Inspect the store devtools.

## Pre-rendered / static sites (Astro, 11ty, Jekyll)

- **Build-time vs runtime**: a "broken page" might be a stale build. Verify the most recent build deployed.
- **Markdown / frontmatter parsing**: a missing meta description or wrong title is a content bug, not visual. Check the source `.md` file's frontmatter.
