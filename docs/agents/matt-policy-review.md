# Independent policy review

Scope: task brief, implementer report, full patch, and targeted reads of the mirrored policy, runtime, and Ship files. The shared repository and implementation mirror were read-only. I did not rerun the implementer's 64 structural checks.

## Spec compliance

**Verdict: Conditional pass; two active routing contradictions remain.** The draft establishes one central Matt route, carries accepted scope and ticket/test decisions forward, authorizes local ticket/integration commits, and limits temporary worker worktrees to registered ownership with serialized shared Git/ref operations. It keeps Ship human-invoked, main-only, SHA/review/protection guarded, and PR-only capable. Diagnosis-only work is separated from explicit repair, with historical evidence and causal calibration. The runtime drafts retain the unrelated engineering, frontend, Context7, GitHub account, functional style, career, and SOP material I inspected. `scripts/matt_git.py` is explicitly a separate dependency; this verdict does not claim its guard is implemented or tested.

1. **P1 — Legacy review route is still an active instruction.** `repo/skills/ship/SKILL.md:24` tells a review-only user to use `/review` or a generic code-reviewer agent. That conflicts with `repo/docs/agents/skill-routing.md:14`, which selects Matt `code-review` on a fixed merge-base and originating spec/tickets, and with the brief's single-route requirement. Replace the parenthetical with the Matt route or link to the central policy.
2. **P1 — AFK approval shortcut can accept material scope.** `runtime/claude-CLAUDE.md:37-38` says that for grill/review questions an AFK flag permits taking the recommendation unless the choice is irreversible or P0. A reversible but material behavior, contract, or test-boundary choice would therefore be accepted without the human decision required by `repo/docs/agents/skill-routing.md:23` and `runtime/claude-CLAUDE.md:21`. Constrain the shortcut to routine choices already inside accepted scope and preserve a human decision for material scope or authority changes.

## Code quality

**Verdict: Good documentation structure, with the two instruction conflicts above needing repair.** The central route is 35 lines, links to the focused diagnosis and restore documents, and the new templates have distinct purposes. The Ship edits keep the existing release gates and make requirement completion depend on implementation plus executed evidence. No broken relative reference was found in targeted reads; the reported validator covers the full mirror. The patch changes `writer_lease.py` only in its docstring, leaving executable lease behavior untouched.

**Non-blocking clarity issue (P2):** `repo/skills/ship/workflow/15-create-pr.md:133-148` still shows a quoted heredoc containing literal `$BODY`, while `:139` asks the agent to fill it manually. If copied as an executable command, the request body is literally `$BODY`; this is fragile now that Matt `pr` owns the draft. Prefer a body file or an unambiguous placeholder recipe when revising this step. This command was pre-existing and the current patch did not introduce the shell behavior.

## Evidence limits

This is a static review of the draft. It does not prove live Codex/Claude skill selection, real Git worktree serialization, PR creation, or Ship merge behavior. The implementer's structural validation was reported as 64/64; no result here implies an independent rerun. Runtime traces and `scripts/matt_git.py` integration remain parent follow-up gates.

## Scoped re-review of fixes

**Spec verdict: pass for the three targeted findings.** `repo/skills/ship/SKILL.md:24` now routes review-only work to Matt `code-review` with the fixed point and source artifacts. `runtime/claude-CLAUDE.md:37-39` restricts AFK recommendations to routine reversible choices inside accepted scope and retains human decisions for material changes. `repo/skills/ship/workflow/15-create-pr.md:130-167` uses a reviewed UTF-8 body file with GitHub `--body-file` and GitLab `--description-file` for create and update; the literal `$BODY` example is gone. The README and central route label 1.3.1/`b0618bc` as migration-verified history and direct readers to the current runtime inventory or CLI.

**Code-quality verdict: conditional pass; one new P2 guard issue.** The create examples in `repo/skills/ship/workflow/15-create-pr.md:134-145` run `test -s "$PR_BODY_FILE"` without `set -e`, `|| exit`, or a conditional. A failed nonempty check therefore falls through to `gh pr create` or `glab mr create`, contrary to the instruction at line 130 to require a readable nonempty file before creation. A focused shell check (`bash -c 'test -s /dev/null; printf "continued after failed test: %s\n" "$?"'`) printed `continued after failed test: 1`. Make the create snippets fail closed and check readability explicitly. The update examples already use `set -euo pipefail`, though an explicit readability check would align them with line 130.

This re-review covered the targeted fixes and nearby command flow only. The implementer reports 65/65 structural checks and six semantic assertions; I did not rerun those checks or test the CLIs against live requests.
