# Semver Bump Rules

Standard semver `vX.Y.Z`. Pick the bump level by analyzing the diff content.

## Decision tree

```
Is the public API affected (signatures, types, behavior of exported symbols)?
├── YES, in a breaking way (removed, signature changed, default behavior changed)
│   └── MAJOR (X+1.0.0)
├── YES, in an additive way (new symbol, new optional param, new endpoint)
│   └── MINOR (X.Y+1.0)
└── NO
    ├── Bug fix or refactor (no behavior change for callers)
    │   └── PATCH (X.Y.Z+1)
    ├── Docs / comments / formatting only
    │   └── PATCH (X.Y.Z+1)
    └── Dependency bump
        ├── Their major bump exposed via your API change → MAJOR
        ├── Their minor/patch hidden behind your stable API → PATCH
        └── Their major bump but you absorbed the change → PATCH
```

## Examples

| Change | Bump |
|--------|------|
| Added `fetchUser(id, options?)` (new function) | MINOR |
| Added optional `{cache: boolean}` to existing `fetchUser(id)` | MINOR |
| `fetchUser(id)` now returns `User \| null` instead of just `User` | MAJOR |
| `fetchUser(id)` now throws on 404 instead of returning null | MAJOR |
| Fixed off-by-one in `fetchUser` retry loop | PATCH |
| Renamed internal helper `_normalize()` (not exported) | PATCH |
| Bumped `@types/node` from 20.x to 22.x (type-only, no API change) | PATCH |
| Bumped `express` from 4.x to 5.x | MAJOR (their breaking changes propagate) |
| Migrated DB schema (additive column) | MINOR |
| Migrated DB schema (dropped column) | MAJOR |
| Added new env var with sensible default | MINOR |
| Added new required env var (breaks deploys without it) | MAJOR |
| README typo fix | PATCH |

## Pre-1.0 special rules

If `CURRENT_VERSION` < `1.0.0`:

- "Breaking" changes can use MINOR instead of MAJOR (signaled by `0.x.0`)
- All bumps are MORE conservative — frequent MINORs are normal for `0.x` projects

But if the user is publishing to a registry where consumers pin `^0.x`, MINOR still implies breaking. Bump MAJOR (`0.x → 1.0`) if you want to signal "API is stable."

## When to ask the user

Always auto-pick PATCH. Always ask for MINOR or MAJOR — even if the diff looks obviously like one, the user might want to bundle multiple MINORs into one release.

## When ALREADY_BUMPED

If the branch already bumped (vs base), skip the bump but use the existing `NEW_VERSION` for the PR title and CHANGELOG. Don't re-bump on top of a previous bump.
