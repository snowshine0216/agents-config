# Restore a preserved workflow

Choose the preservation record for the host and change being undone. The [local runtime receipt](local-runtime-receipt.json) records this host's adoption and private backup location. The older [skill inventory](skill-inventory.json), [verification](verification.md), and restoration receipts describe the historical migration on another host. The recorded archive `/Users/snow/.agents-archive/2026-10-09-matt-single-route` is historical and is unavailable on this host; its bytes must be recovered before claiming a complete historical rollback. Keep runtime configuration backups private.

## Undo this host's runtime adoption

Finish or pause active work first and record checkout owners, integration state, and evidence. Set `LOCAL_ARCHIVE` to the private archive recorded in the receipt, then verify preserved bytes and temporary restoration:

```bash
python3 scripts/local_matt_migration.py verify --archive "$LOCAL_ARCHIVE"
```

The helper's `preserve` command creates a new private backup and refuses an existing archive; `deploy` applies the accepted migration after safety checks. `verify` restores into a temporary fixture and removes it. The helper deliberately offers **no live restore command**. For a deliberate live rollback, restore only the reviewed manifest-owned files, bindings, and steering bytes from `payload/` under verified ownership. Preserve unrelated settings, project changes, and foreign checkouts; recover original link targets and modes from `local-manifest.json`. Reconcile selected native plugin activation before enabling restored discovery, then inspect both catalogs.

The executed local rehearsal restored all 439 entries with zero mismatches. Original local Codex `stage-done` and `implementation-plan` folders lacked `SKILL.md`, so a direct original Codex catalog rehearsal correctly found them unavailable. A separate fixture-only test linked Codex `stage-done` discovery to the exact restored Claude package, disabled Matt for that invocation, and selected the restored metadata successfully. All direct package links and the required Claude plan template were preserved. That mapping is a catalog proof only: source instructions still refer to the historical stage route and external plugin capabilities, which require separate reconciliation and execution checks before live use. The test changed no global runtime and removed its fixture. See [local verification](local-verification.md) for private evidence names and remaining gaps.

This local backup undoes adoption on this host; it does not reconstruct the absent 31-package historical archive.
## Restore the historical legacy workflow

The historical complete bundle held 31 legacy packages, templates, pre-migration runtime configuration, manifests, and restore checks. Git checkpoint `7a1f459` and incoming-main baseline `0ef7223` provide historical comparisons, not instructions to reset current project work.

The default rollback is **exact original**: the pre-sync snapshot plus the eight `runtime-before` copies. The **reconciled legacy baseline** is an optional archival comparison: it overlays the archived 31 packages and three template files onto the original tree and includes later reconciliation changes. Its archived `stage-done` package has a reference to an intentionally deleted `autodev` file, so that variant is not execution-ready until the gap is resolved. Keep it separate from exact-original recovery. The old workflow's recorded baseline was 115 passing and five failing checks. Restoration proves preserved bytes and discovery conditions, not repairs to those historical failures.

1. Recover the complete original archive and choose its verified path. Finish or pause active tickets, inspect current checkout/tasks, and record branch, owner, integration state, and evidence. Start a fresh non-protected branch from the current intended base under verified ownership; keep later project commits.
2. Deactivate conflicting Matt discovery in every affected runtime before enabling legacy skills. In Claude, disable `mattpocock-skills@mattpocock`; keep `mattpocock-skills@claude-plugins-official` disabled if present. Use native controls and inspect the catalog. Keep the plugin cache pristine.
3. Read `pre-sync/manifest.json`, `runtime-before/manifest.json`, and preservation verification. Select exact-original package/template/steering bytes from `pre-sync/files.tar.gz` and matching runtime backups deliberately; preserve unrelated current settings. Use `legacy/manifest.json` only for the optional reconciled comparison and account for its reference gap. Historical `codexDisabledLegacyPaths` values belong to the original host: map selected resources to verified local installed paths before changing entries in `~/.codex/config.toml`. Retain unrelated disables and plugin registrations.
4. Verify hashes, paths, modes, symlinks, metadata, references, and discovery inventories against the selected manifests. Resolve duplicate identities, run the restored workflow's validation, then run a small end-to-end route rehearsal. Record differences and inherited failures.
5. Reactivate only the verified legacy route. Leave foreign/unowned worktrees untouched; report every pending owned cleanup.

Fixture checks from the repository root require no private archive:

```bash
python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v
node --test tests/diagnosis/evals/test/*.test.mjs
```

For recovered real archive evidence, provide its actual path explicitly:

```bash
python3 scripts/verify-preservation-snapshot.py "$LEGACY_ARCHIVE/pre-sync"
python3 scripts/verify-legacy-restore.py "$LEGACY_ARCHIVE"
```

Set `LEGACY_ARCHIVE` to the complete recovered bundle before these commands. Use `scripts/rehearse-codex-discovery.py --help` for the catalog rehearsal interface. Historical diagnosis checks preserve package evidence; they do not prove current Matt runtime behavior.

## Release and native updates

Restoration grants no release authority. Follow the repository's protected-branch gates for releases; a PR-only request ends at the requested PR. Matt `pr` supplies its body. Use native Codex marketplace updates for `mattpocock`, then verify the installed identity/version and catalog. On Claude, the direct marketplace is `mattpocock/skills`; use native install/update controls for `mattpocock-skills@mattpocock`. Inspect the native marketplace auto-update setting before relying on it. Keep edited copies out of bulk updates and preserve the native plugin source.
