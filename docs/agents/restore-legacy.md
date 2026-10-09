# Restore the archived legacy workflow

The offline archive at `/Users/snow/.agents-archive/2026-10-09-matt-single-route` contains the complete 31-package legacy workflow bundle, templates, and pre-migration runtime configuration, with manifests and restore checks. Git checkpoint `7a1f459` and incoming-main baseline `0ef7223` provide historical comparison points; neither is a command to reset current project work.

The default rollback is **exact original**: the pre-sync snapshot plus the eight `runtime-before` copies. The **reconciled legacy baseline** is an optional archival comparison: it overlays the archived 31 packages and three template files onto the original tree and includes later reconciliation changes. Its archived `stage-done` package has a reference to an intentionally deleted `autodev` file, so that variant is not execution-ready until the gap is resolved. Do not mix its bytes into an exact-original recovery. The old workflow's recorded baseline was 115 passing and five failing checks. Restoration proves preserved bytes and discovery conditions, not that those five historical failures have been repaired.

1. Finish or pause active tickets and record their branch, worktree owner, integration state, and evidence. Inspect the current checkout and active tasks. Start a fresh non-protected branch from the current intended base; keep later project commits.
2. Deactivate conflicting Matt discovery in each affected runtime before enabling legacy skills. In Claude, disable `mattpocock-skills@mattpocock`; keep the older `mattpocock-skills@claude-plugins-official` copy disabled if present. Use native plugin controls and inspect the resulting skill catalog. Keep the Matt plugin cache pristine.
3. Read `pre-sync/manifest.json`, `runtime-before/manifest.json`, and their preservation verification. By default, select exact-original package, template, and steering bytes from `pre-sync/files.tar.gz` and restore the matching `runtime-before` backups deliberately onto the new branch; preserve unrelated current settings and later project changes. Use `legacy/manifest.json` only if you deliberately choose the optional reconciled comparison and account for its known reference gap. Codex currently has 31 exact `SKILL.md` paths disabled in `~/.codex/config.toml`, listed under `codexDisabledLegacyPaths` in [skill inventory](skill-inventory.json). Re-enable or remove only the selected path-disable entries for packages you deliberately restore; retain unrelated disabled paths, configuration, and installed-plugin registry entries.
4. Verify archive hashes, paths, modes, symlinks, skill metadata, local references, and the active discovery inventory against the manifests before reactivation. Resolve any duplicate skill identities, then run the restored workflow's own validation and a small end-to-end route rehearsal. Record differences from the checkpoint.
5. Reactivate the selected legacy route only after verification. Leave foreign or unowned worktrees untouched; report any owned cleanup still pending.

Restoration does not grant release authority. `ship` remains human-invoked and enforces protected-branch gates; an explicit PR-only request stops after the request is created or updated. Matt `pr` supplies its body. Claude marketplace auto-update must be checked in the native UI before relying on it.

Current fixture checks from the repository root are:

```bash
python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v
python3 scripts/verify-legacy-restore.py /Users/snow/.agents-archive/2026-10-09-matt-single-route
node --test tests/diagnosis/evals/test/*.test.mjs
```

The diagnosis tests are historical package checks; passing them does not prove the active Matt diagnosis route or runtime discovery. Keep executed results with the restoration record.

Do not hard-reset the current repository or delete an unowned worktree to restore this workflow. For future pristine Matt updates, use the native Codex marketplace upgrade for `mattpocock`, then verify the newly installed plugin version and identity. On Claude, the verified source is Matt's direct marketplace: `claude plugin marketplace add mattpocock/skills`, `claude plugin install mattpocock-skills@mattpocock`, and manual `claude plugin update mattpocock-skills@mattpocock`. Its custom-marketplace auto-update is off by default; an optional opt-in lives in `/plugin` → Marketplaces → `mattpocock` → Enable auto-update. Check the active setting before relying on it. Do not add a custom updater or run a bulk skills update over edited copies.
