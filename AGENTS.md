# Agent workflow

Use the workflow, skills, tools, and Git approach that best fit the task and the current repository. Follow project-specific requirements where they apply; do not require a particular workflow, model, agent role, worktree helper, or routing receipt by default.

<!-- operating-contract:start -->
Shared workflow contract: read `~/.agents/OPERATING-CONTRACT.md` (plan-first, binary scoring, two-speed checks, independent read-only grading, strictest-rule-wins permissions). Client-specific settings remain active.
At task intake, route through `using-agent-skills` and the shared operating contract. Select relevant skills and checks without waiting for the user to name them. Reassess when scope changes, a correction arrives or the diff introduces new risks. Run authorized checks as work proceeds and before claiming completion. Respect planning-only requests, explicit skill restrictions and stricter project permissions. Report missing evidence.
<!-- operating-contract:end -->
