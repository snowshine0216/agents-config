# Third-party skills (on disk, not tracked)

Since 2026-12-20, `skills/*` is git-ignored except the first-party skills that `.gitignore` allowlists
(`codebase-analysis`, `quiz-me`, `daily-activity-summary`). Third-party skills stay installed on disk;
this file and `.skill-lock.json` record where to reinstall them from. Git history before this date still contains them.

| Skills | Source | Reinstall |
|---|---|---|
| 26 Addy skills (accessibility-engineering … using-agent-skills; accessibility-engineering added 2026-12-20 at 6d9652e) | addyosmani/agent-skills (commits in `.skill-lock.json`) | `npx skills add addyosmani/agent-skills` |
| find-skills | vercel-labs/skills (`.skill-lock.json`) | `npx skills add vercel-labs/skills` |
| create-verification-skill, maintain-verification-skill, benchmark-checklist, no-comments | Pstack (`SOURCE.md` in each skill, at 9fa04c9) | copy from the Pstack repo at the recorded commit |
| clean-code | ClawForge | upstream repo |
| frontend-design, skill-creator, xlsx | Anthropic skills (LICENSE.txt in each) | anthropics/skills |
| playwright | Apache-2.0 (LICENSE.txt) | upstream repo |
| web-design-guidelines | vercel-labs | upstream repo |
| receiving-code-review | obra/superpowers | upstream repo |
| find-docs, context7 | Context7 | `ctx7` setup |
| architecture-diagram | upstream author | upstream repo |
| grill-me, grill-with-docs, grilling | Matt Pocock skills | upstream repo |
| orca-cli, orca-computer-use, orchestration | Orca | installed by Orca |
| volcengine-* (6) | volcengine-agent-toolkit | installed by the Volcengine plugin |

Retired 2026-12-20 (archived under `~/Archive/agents-pre-1a-20261220/retired-skills/`, replaced by shared commands):
`bootstrap-trust-loop` → `bootstrap.mjs --dry-run` + `doctor.mjs`; `correction-guard` and `correct` →
debugging-and-error-recovery + test-driven-development + the `correction.proof` rule.

A full pre-change archive of `~/.agents` is `~/Archive/agents-pre-1a-20261220/agents-dir.tgz`.

**If a checkout or pull deletes them.** Moving the checkout from a commit that tracked these skills (before
2026-12-20) to one that does not deletes their files; the PR #16 pull did this on 2026-12-21. The
`post-checkout`/`post-merge` hooks print the affected skills and a `git restore --source=<previous commit>`
command. The previous commit holds an older version, so run `make parity` afterwards and, for any
skill it reports, copy it from `agents-dir.tgz` or reinstall it from the source above.
