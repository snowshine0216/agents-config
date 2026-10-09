# Runtime inventory for single Matt route

Read-only audit. Runtime files were not changed. JSON records exact paths, hashes, aliases, policy lines and plugin state.

Matt plugin manifest contains 27 promoted skills. Twenty-four already exist in ~/.agents/skills; implement-spec, pr and retro are new. Claude has discovery symlinks to all 24 existing promoted skills. Codex user skill dir contains only .system.

Smallest safe activation: disable 24 existing promoted paths and six legacy workflow paths in Codex config; archive and unlink matching Claude symlinks; activate pristine plugin; leave local source bundles recoverable. Retire local brainstorming, implementation-plan, stage-done, diagnose, to-prd and to-issues. Retired source copies must remain disabled or outside discovery roots even if renamed. Preserve stale-upstream independent utilities unless they actually route into old workflow.

Claude has independent ship and qa directories with different hashes and contents from shared versions. Preserve these completely before replacing only the discovery binding with canonical versions. Do not clean unrelated directories.

Claude Superpowers is demonstrably installed and enabled: ~/.claude/settings.json enabledPlugins["superpowers@claude-plugins-official"]=true; installed registry points to 6.2.0; SessionStart hook injects using-superpowers. Disable plugin, retain installation. Codex has a stale superpowers@openai-curated=true selector and cache, but CLI parent evidence says alternate install is disabled and curated-remote is uninstalled. Cache/config are insufficient activation proof; no Superpowers skill is in current session catalog.

Global conflicting route lives in ~/.codex/AGENTS.md, ~/.claude/AGENTS.md, ~/.claude/CLAUDE.md and ~/.claude/PLAYBOOK.md. Remove blanket legacy plan/stage gates, Superpowers executor preference, mandatory autodev and session splits; permit explicit implement-spec owned worktrees and local scoped commits without invoking Ship. Keep human Ship as publication boundary, integrated verification, requirement evidence, frontend Playwright, handoffs, protected branch safeguards and unrelated domain routing.

~/.agents/.skill-lock.json retains ownership for old skills.sh installs. Snapshot and reconcile promoted/deprecated workflow entries so update cannot reintroduce stale aliases. Keep nonconflicting utilities such as caveman and merge conflict helpers.

Matt defaults still require an explicit standing approval/delegation overlay to avoid repeated routine approvals. This must be global steering, rather than modifying pristine plugin cache files.
