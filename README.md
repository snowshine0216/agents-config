# agents-config

Personal reusable agent skills and workflow templates.

## Layout

- `skills/` — installed and locally maintained agent skills
- `templates/` — shared plan and handoff templates
- `.skill-lock.json` — package-manager lockfile for installed skills

This repository intentionally excludes local environment files and operating-system metadata.
The large nested `skills/gstack.bak/` checkout is also excluded; it retains its own Git history.
