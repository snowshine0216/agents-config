# Agent workflow

For feature discovery, specs, tickets, implementation, bug outcomes, reviews, and releases, read [docs/agents/skill-routing.md](docs/agents/skill-routing.md) before choosing a route. Work on a non-protected branch, never directly on `main`, `master`, or `m2021`.

For Git mutations, use the ownership and serialization rules in that routing document. An explicitly invoked Matt `implement-spec` run may create fresh, temporary, owned ticket worktrees; existing foreign worktrees remain under their current owners. The migration of this policy uses the existing checkout.

For Codex planning/review decisions, coordination, or subagent dispatch, read [model routing](docs/agents/model-routing.md). Keep configured role settings and record native runtime observations before completion or release.
