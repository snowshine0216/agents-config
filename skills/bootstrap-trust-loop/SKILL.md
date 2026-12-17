---
name: bootstrap-trust-loop
description: "Non-destructively scaffold a minimal verification trust loop (AGENTS/CLAUDE pointers, feature map, correction ledger, criteria registry, and verify skill skeleton) in any Node, Python, or CLI project without adding unrequested dependencies or overwriting existing user files."
---

# Bootstrap Trust Loop

Initialize a minimal, project-owned verification trust loop in a repository without adding dependencies, touching account/GitHub settings, or overwriting existing custom commands or docs.

## Steps

1. **Dry-run first:** Run `node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo <path> --dry-run` to inspect detected stack (`node`, `python`, `generic`), existing runners (`test`, `check:fast`, `verify`, `gate`), files to create, and existing files preserved.
2. **Apply non-destructively:** Run `node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo <path>` once the dry-run plan is reviewed. Existing `CLAUDE.md`, `AGENTS.md`, `package.json` scripts, and user files are never overwritten.
3. **Verify idempotency:** Re-run with `--dry-run` and confirm `created: []` (no unintended diff).
4. **Diagnose:** Run `node ~/.agents/scripts/trust-loop/doctor.mjs --repo <path>` to confirm pointers, commands, hooks, and feature recipes are consistent.
5. **Grow from real behavior:** Add one real user journey, one domain invariant, and an independent read-only review via `~/.agents/scripts/trust-loop/reviewer.mjs` before enabling heavier analysis tools.

## Evidence boundary

Inspect `records` in the bootstrap result and reuse canonical QA maps and ledgers (including YAML maps and `docs/qa/corrections.md`). An existing QA system must not receive parallel authority records. Adapt unknown paths explicitly. Static doctor/client configuration does not prove client discovery: retain a fresh authorized client probe separately. See `~/.agents/scripts/trust-loop/README.md` for exact typed reviewer evidence, stage manifests, discovery challenge API, and offline client/control matrix validation. Do not execute live clients without the project's existing authority and budget.
