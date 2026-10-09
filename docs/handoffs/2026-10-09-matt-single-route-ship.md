# Handoff: explicit Matt migration Ship

## Active work

- Goal and authority: the human explicitly requested Ship to main and asked whether TOML configuration files were added. This supersedes the earlier implementation-only release boundary; local Ship still checks eligibility, protection and exact reviewed head before publication/merge.
- Source branch: `codex/matt-single-route-xuyin-20261009`. Reviewed release code `a9760ce834523c4bf6991d68e50a0f206ba8150c`, fixed baseline `6f0d44190a3f52c688910508d6f7a0f716f964dc`; release evidence documents follow in a scoped commit identified through their Git history.
- Parent holds Ship lease `codex-root` / `ship-matt-single-route` through scoped publication and releases it before returning. Workers do no Git mutation. Before future mutations, inspect current lease ownership and hosted state.
- Foreign QA alias `skills/qa-wdio-fix-jobs` and checkout `/Users/xuyin/Documents/Repository/qa-skills-worktrees/diagnosis-repair-global` remain excluded and untouched.

## Evidence and decisions

- Fresh 75/75 Python tests, 3/3 historical Node checks, syntax compilation, 239-file snapshot verification and 439-entry runtime restore passed. No static typechecker is configured or claimed. [Local verification](../agents/local-verification.md) maps evidence to the accepted requirements.
- Fresh Standards, Spec and adversarial reviewers cleared release code `a9760ce`; each executed 22 focused tests. Reproduced late-failure P2 is closed by preparing all required steering and Ship layout/text before mutation, with six additional whole-home unchanged-state regressions. [Review record](../agents/local-review.md).
- No TOML files were added to Git. Earlier adoption changed existing `~/.codex/config.toml` privately, adding 28 retired-skill disable entries; Ship itself changed no live runtime configuration. Other current project entries have uncertain provenance and are not attributed here. No raw configs enter the PR.
- The [actual three-ticket native probe](../agents/local-route-probe-receipt.json) remains verified: child RED/GREEN, 19 final tests, seven external oracle cases, two independent reviews, fixture main unchanged and three owned workers removed. Failed ephemeral delegation remains preserved as unverified, not rewritten as successful.
- Historical complete archive remains unavailable on this host. Local restore/cross-runtime catalog proof preserves original bytes and explicitly retains inherited legacy-reference/health gaps. Controlled fixture proof is not production application QA.
- Repository versioning remains commit-based; no VERSION, CHANGELOG or TODOS file exists in this configuration repository.

## Resume

Hosted PR state and the private terminal receipt `/Users/xuyin/.agents-archive/2026-10-09-matt-single-route-local/ship-receipt.json` determine whether publication completed and whether an eligible merge occurred. The receipt is written after terminal verification. Find the branch's hosted PR with:

```bash
gh pr list --repo snowshine0216/agents-config --head codex/matt-single-route-xuyin-20261009 --state all
```

This document records reviewed source and release authority without claiming an unconfirmed merge. Inspect the hosted base/head, protection and checks before any subsequent action; retain the published branch if gates prevent merge. No implementation work or migration worker integration remains pending. Preserve foreign paths and follow the [restore guide](../agents/restore-legacy.md) for deliberate local recovery.
