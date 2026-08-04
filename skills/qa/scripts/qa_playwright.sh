#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "Usage: qa_playwright.sh <playwright-cli arguments...>" >&2
  exit 2
fi

if ! qa_repo_root="$(git rev-parse --show-toplevel 2>/dev/null)"; then
  echo "Run QA from inside the target Git repository." >&2
  exit 1
fi

if ! command -v npx >/dev/null 2>&1; then
  echo "npx is required; follow the playwright skill's Node.js prerequisite instructions." >&2
  exit 1
fi

if [ -n "${CODEX_HOME:-}" ] && [ -x "$CODEX_HOME/skills/playwright/scripts/playwright_cli.sh" ]; then
  qa_pwcli="$CODEX_HOME/skills/playwright/scripts/playwright_cli.sh"
elif [ -x "$HOME/.agents/skills/playwright/scripts/playwright_cli.sh" ]; then
  qa_pwcli="$HOME/.agents/skills/playwright/scripts/playwright_cli.sh"
elif [ -x "$HOME/.codex/skills/playwright/scripts/playwright_cli.sh" ]; then
  qa_pwcli="$HOME/.codex/skills/playwright/scripts/playwright_cli.sh"
else
  echo "Playwright CLI wrapper not found in the installed skill roots." >&2
  exit 1
fi

qa_repo_name="$(basename "$qa_repo_root")"
qa_branch="$(git -C "$qa_repo_root" branch --show-current 2>/dev/null || true)"
qa_runner_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
qa_run_id="$(basename "$qa_runner_dir")"
qa_path_id="$(printf '%s' "$qa_repo_root" | cksum | awk '{print $1}')"
qa_session="qa-${qa_repo_name}-${qa_branch:-detached}-${qa_path_id}-${qa_run_id}"
qa_session="$(printf '%s' "$qa_session" | sed 's/[^A-Za-z0-9_-]/-/g')"
qa_evidence_dir="$qa_runner_dir/evidence"

mkdir -p "$qa_evidence_dir"

if [ "$1" = "--qa-evidence-dir" ]; then
  printf '%s\n' "$qa_evidence_dir"
  exit 0
fi

export PLAYWRIGHT_CLI_SESSION="$qa_session"
cd "$qa_evidence_dir"
exec "$qa_pwcli" "$@"
