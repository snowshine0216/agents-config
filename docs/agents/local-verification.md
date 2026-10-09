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
- Implementation closeout Python fixture suite: 69/69 passed under default `python3`, including portable archive tests and local migration safety checks. The canonical Codex Ship validator returned valid; no generic validator result is claimed for the Claude wrapper.
- Code verification binds `2172ecdafa88536aee72d1c7b5da1db5ebda1f98`: 69/69 Python fixture tests and `compileall` passed. Compilation is a syntax check; no Python static typechecker is configured or claimed.
- Standards and Spec reviewers independently rereviewed code revision `2172ecdafa88536aee72d1c7b5da1db5ebda1f98` against fixed baseline `6f0d44190a3f52c688910508d6f7a0f716f964dc`. Both report no important open findings; both ran 16 focused tests successfully. See [local review](local-review.md).
- The initial ephemeral behavioral probe failed because delegated-agent execution was not verifiable (`delegationNotVerified`); its failed receipt and verified owned cleanup are retained. The persisted-session retry passed actual native CLI execution, delegated child RED/GREEN, integration and both review axes, plus an external acceptance oracle. See [native route probe receipt](local-route-probe-receipt.json).

## Ship verification after explicit release request

The human subsequently invoked Ship to main. This extends the earlier implementation-only authority to release through local Ship's eligibility and exact-head gates; it does not authorize bypassing protection. Release code revision is `a9760ce834523c4bf6991d68e50a0f206ba8150c`, against fixed baseline `6f0d44190a3f52c688910508d6f7a0f716f964dc`.

- Fresh release verification: 75/75 Python tests, 3/3 historical Node diagnosis tests, and syntax compilation passed. Snapshot preservation again verified 239 files; temporary runtime restoration again verified 439 entries. No static typechecker is configured or claimed.
- Fresh Standards, Spec and adversarial review all cleared this code revision; each executed 22 focused tests. The adversarial P2 was reproduced on the earlier implementation closeout and repaired before release: both steering candidates and Ship layout/text are prepared before retiring any bindings. Six additional regression cases assert the whole fixture home remains unchanged when preflight rejects deployment. See [local review](local-review.md).
- Ship preparation changed no live runtime configuration. No TOML files were added to Git. Earlier adoption updated the existing `~/.codex/config.toml` outside Git with 28 additional retired-skill disable entries. Other current project entries are not attributed to this migration without evidence. Raw runtime files and backups remain private.
- Foreign QA alias and worktree remain excluded and untouched. This existing unversioned configuration repository has no VERSION, CHANGELOG or TODOS source; release identity is commit-based.

Publication and merge status come from the hosted PR and private Ship receipt, not these prepublication verification results. See [Ship handoff](../handoffs/2026-10-09-matt-single-route-ship.md). The previous native three-ticket fixture remains valid workflow evidence; release preflight repair did not alter that fixture's reviewed code or ownership record.

## Actual local three-ticket route proof

The [native route probe receipt](local-route-probe-receipt.json) binds a persisted Codex invocation to its actual child tool traces. The approved offline standard-library Python fixture linked three tickets to one spec: T1 and T2 were independent; T3 depended on both. Six agents ran: three implementers, a merger and two independent reviewers. Each implementer executed a failing RED test before passing GREEN checks. Integrated tests passed at 5, 10, 19 and 19 tests, with four successful compileall runs. Both reviewers executed 19 tests and found no issues at fixture code revision `37bad9633290cd63923faf80a92441324ccc2111`.

The external oracle passed seven fixed acceptance cases and separately confirmed fixture main unchanged, all three tickets done, three owned worker directories absent and the run closed. Parent independently reran the seven-case oracle and all 19 fixture tests, inspected unchanged fixture main `9fd77ae4d1e19a4e78954c87016527aec792be9f`, clean sole integration worktree, and closed run with three removed workers. Final fixture integration commit is `ea2f9cb23469ecb2ffcbe03ebc995044ed4ce10f`; its delta from reviewed code changes only evidence and three ticket status/timestamp files. No release, push, PR, protected merge or repeated approval occurred. Private execution events, owned rollouts, test trace and oracle receipt remain under `/Users/xuyin/.agents-archive/2026-10-09-matt-native-persisted-examadbf`. This is current workflow acceptance proof in a controlled fixture, not production application QA.

## Acceptance coverage and limits

| Accepted requirement | Executed local evidence |
| --- | --- |
| Preserve current local runtime bytes and undo adoption | 239-file snapshot and 439-entry restore verified; [runtime receipt](local-runtime-receipt.json) holds safe backup metadata |
| One active feature route with native plugin pristine | Fresh Codex catalog, 33 retired bindings, native Claude configuration and 27/27 upstream sources in each plugin |
| Consolidated acceptance, scoped commits, explicit Ship | Current steering/routing inspection and actual three-ticket probe: no repeated approval or release commands |
| Owned Git topology and serialized integration | 75 passing release fixture tests (69 at implementation closeout); actual delegated run closed with three workers removed and main unchanged; foreign checkout untouched |
| Frontend QA and Standards/Spec review | [Fixed-revision migration review](local-review.md) and independent actual probe review; frontend proof remains policy because no application frontend changed |
| Historical rollback preservation | Original reports remain historical; complete old-host restoration is unverified locally because its archive is absent |

A native catalog proves discovery, not the complete behavior of a new multi-ticket feature run. Earlier three-ticket and diagnosis probes remain historical evidence in [verification](verification.md). Current three-ticket behavioral proof is recorded above and in the linked safe receipt. Passing structural tests alone is insufficient to claim behavioral completion.
