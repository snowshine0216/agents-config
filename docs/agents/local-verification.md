# Local adoption verification

This record distinguishes executed local evidence from historical migration reports. The accepted [plan](../plans/2026-10-09-matt-single-route.md) is already merged at `6f0d44190a3f52c688910508d6f7a0f716f964dc`; runtime adoption is performed on `codex/matt-single-route-xuyin-20261009`. Consult [local runtime receipt](local-runtime-receipt.json) for deployed runtime paths, backup identity, and current discovery results.

## Executed before adoption

- The parent's local hash comparison found 27/27 installed Codex Matt skill sources match the historical upstream hashes. This proves those skill sources are pristine, not that every runtime binding is active.
- `node --test tests/diagnosis/evals/test/*.test.mjs`: 3/3 passed. These are preserved historical diagnosis checks.
- Canonical Ship's `quick_validate.py` returned valid. This checks skill structure, not release authority.
- `python3 -m unittest discover -s tests/matt-workflows -p 'test_*.py' -v`: 40 ran, 39 passed, one errored because `test_truncated_archive` required the unavailable previous-host archive. The portability change replaces that external fixture dependency; later results must be recorded separately.

## Executed after local deployment

- Preservation verification: 239 checkout snapshot files, zero mismatches; local runtime fixture restoration: 439 entries, zero mismatches, unrelated work retained.
- Native Codex catalog: a fresh actual invocation exited 0 and explicitly selected `to-spec`, `to-tickets`, `implement-spec`, `retro`, and canonical `ship`. Matt selections resolve to the installed native 1.3.1 plugin and Ship to the canonical local skill. `brainstorming`, `implementation-plan`, and `stage-done` were unavailable. Private evidence: `native-codex-catalog-response.json` and `native-codex-catalog-events.jsonl` under the receipt's archive.
- Deployment retired 33 competing local bindings. Claude direct Matt 1.3.1 is enabled; the older Matt marketplace copy, Superpowers, feature-dev, and official code-review plugin are disabled. Configuration inspection establishes these settings; it does not claim an independent fresh Claude native-catalog rehearsal.
- The initial exact local restore catalog probe failed: preserved local Codex `stage-done` and `implementation-plan` directories contained no `SKILL.md`. Its failed receipt is retained. The subsequent fixture-only mapped rehearsal passed: 439 entries restored and verified before a temporary Codex binding selected the exact restored Claude `stage-done/SKILL.md`; `implement-spec` was unavailable, Matt was disabled only for that invocation, global runtime remained untouched, and the fixture was removed. Private evidence: `native-local-restore-mapped-{receipt.json,response.json,events.jsonl}`. Ten direct Markdown links and the Claude plan template exist in preserved bytes. This proves remapped metadata discovery; historical stage/external-plugin dependencies and behavioral health still require reconciliation before live legacy use.
- Final current Python fixture suite: 64/64 passed under default `python3`, including portable archive tests and local migration safety checks. The canonical Codex Ship validator returned valid; no generic validator result is claimed for the Claude wrapper.
- Actual local multi-ticket behavioral probe and final fixed-revision review remain pending. The first ephemeral probe failed because its coordinator wrote directly and performed integration/cleanup in the disposable fixture; that failure is retained. A persisted-session retry is pending and cannot yet support a behavioral completion claim.

## Acceptance coverage and limits

| Accepted requirement | Local proof to retain |
| --- | --- |
| Preserve current local runtime bytes and undo adoption | Private backup manifest/hash verification and temporary restore rehearsal; receipt records only safe metadata |
| One active feature route with native plugin pristine | Current native catalogs, retired-path/config checks, plugin source hashes |
| Consolidated acceptance, scoped commits, explicit Ship | Central routing policy and current steering inspection |
| Owned Git topology and serialized integration | Real Git fixture tests, current lease and untouched foreign checkout |
| Frontend QA and Standards/Spec review | Central completion contract, fixed-revision review results; no application frontend changes in this migration |
| Historical rollback preservation | Original reports remain historical; complete old-host restoration is unverified locally because its archive is absent |

A native catalog proves discovery, not the complete behavior of a new multi-ticket feature run. Earlier three-ticket and diagnosis probes remain historical evidence in [verification](verification.md). Record any fresh local workflow probe separately. Passing structural tests alone is insufficient to claim behavioral completion.
