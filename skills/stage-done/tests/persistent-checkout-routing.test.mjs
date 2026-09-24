import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const occurrences = (text, value) => text.split(value).length - 1;

const assertCanonicalLease = (text) => {
  assert.match(text, /writer_lease_dir="\$writer_git_common_dir\/qa-writer-lease"/);
  assert.doesNotMatch(text, /writer_checkout_id/);
  assert.ok(occurrences(text, 'set -euo pipefail') >= 2);
  assert.ok(occurrences(text, 'writer_checkout=$(git rev-parse --show-toplevel)') >= 2);
  assert.ok(occurrences(text, 'writer_git_common_dir=$(git rev-parse --git-common-dir)') >= 2);
  assert.match(text, /if ! mkdir "\$writer_lease_dir"/);
  assert.match(text, /writer_lease_created=0/);
  assert.match(text, /trap 'writer_cleanup_acquisition' EXIT/);
  assert.doesNotMatch(text, /EXIT HUP INT TERM/);
  assert.match(text, /rm -f "\$writer_lease_dir\/owner"/);
  assert.match(text, /writer_lease_created=1/);
  assert.match(text, /trap - EXIT/);
  const cleanup = text.slice(text.indexOf('writer_cleanup_acquisition()'));
  const status = cleanup.indexOf('writer_status=$?');
  const disable = cleanup.indexOf('trap - EXIT');
  const owned = cleanup.indexOf('[ "$writer_lease_created" -eq 1 ]');
  const removePartial = cleanup.indexOf('rm -f "$writer_lease_dir/owner"');
  const preserve = cleanup.indexOf('exit "$writer_status"');
  assert.ok(status < disable && disable < owned && owned < removePartial && removePartial < preserve);
  const release = text.toLowerCase().slice(text.toLowerCase().indexOf('release only its own lease'));
  const ownerCheck = release.indexOf('cat "$writer_lease_dir/owner"');
  const remove = release.indexOf('rm "$writer_lease_dir/owner"');
  const directory = release.indexOf('rmdir "$writer_lease_dir"');
  assert.ok(ownerCheck >= 0 && ownerCheck < remove && remove < directory);
};

test('workspace instructions require one persistent checkout and bounded verification worktrees', () => {
  const instructions = read('AGENTS.md');

  assert.match(instructions, /one persistent project checkout/i);
  assert.match(instructions, /non-protected branch isolation/i);
  assert.match(instructions, /explicit owner instruction/i);
  assert.match(instructions, /serialize.*writers.*index.*branch/i);
  assert.match(instructions, /temporary verification worktree/i);
  assert.match(instructions, /path/i);
  assert.match(instructions, /owner/i);
  assert.match(instructions, /lifetime/i);
  assert.match(instructions, /before and after/i);
  assert.match(instructions, /success.*failure/i);
  assert.match(instructions, /report any leftovers/i);
  assert.match(instructions, /one named writer lease/i);
  assert.match(instructions, /parent\/orchestrator grants it/i);
  assert.match(instructions, /waits/i);
  assert.match(instructions, /release before another writing agent/i);
  assert.match(instructions, /read-only/i);
  assert.match(instructions, /unknown ownership stops writes, index, and branch operations/i);
  assertCanonicalLease(instructions);
});

test('multi-stage plans reuse one checkout and constrain verification exceptions', () => {
  const template = read('templates/plan-template.md');

  assert.match(template, /same persistent project checkout/i);
  assert.match(template, /planning, implementation, reviews, stages, and subagents/i);
  assert.match(template, /sequentially switch stage and integration branches/i);
  assert.match(template, /temporary verification worktree/i);
  assert.match(template, /path.*owner.*lifetime/i);
  assert.match(template, /pre\/post/i);
  assert.match(template, /inventory/i);
  assert.match(template, /one named writer lease/i);
  assert.match(template, /parent\/orchestrator grants it/i);
  assert.match(template, /waits/i);
  assert.match(template, /release before another writing agent/i);
  assert.match(template, /parallel agents.*read-only/i);
  assert.match(template, /unknown ownership stops writes, index, and branch operations/i);
  assertCanonicalLease(template);
});

test('stage closure and next prompts route through the same checkout', () => {
  const skill = read('skills/stage-done/SKILL.md');
  const merge = read('skills/stage-done/references/merge.md');
  const handoff = read('skills/stage-done/references/handoff-refresh.md');
  const prompt = read('skills/stage-done/references/next-prompt.md');
  const resolve = read('skills/stage-done/references/resolve.md');

  assert.match(skill, /same persistent project checkout/i);
  assert.match(merge, /same checkout/i);
  assert.match(merge, /path/i);
  assert.match(merge, /owner/i);
  assert.match(merge, /lifetime/i);
  assert.match(merge, /inventories/i);
  assert.match(merge, /before and after/i);
  assert.match(merge, /success/i);
  assert.match(merge, /failure/i);
  assert.match(merge, /report leftovers/i);
  assert.match(handoff, /checkout root/i);
  assert.match(handoff, /legacy `kept worktree` label/i);
  assert.match(handoff, /same persistent checkout path/i);
  assert.match(handoff, /never create a/i);
  assert.match(handoff, /worktree to satisfy that field/i);
  assert.match(prompt, /same checkout/i);
  assert.doesNotMatch(prompt, /worktree kept/i);
  assert.match(prompt, /persistent checkout path \+ recorded integration branch/i);
  assert.doesNotMatch(prompt, /absolute worktree path \+ branch/i);
  assert.match(prompt, /inspect repository status and active tasks/i);
  assert.match(prompt, /exact verified integration ref/i);
  assert.match(prompt, /recorded integration branch/i);
  assert.match(prompt, /literal routing commands before the app command/i);
  assert.match(prompt, /POSIX-safe single-quote escaping/i);
  const routeCommands = [
    'set -euo pipefail',
    'cd -- "$writer_recorded_checkout"',
    'test "$(git rev-parse --show-toplevel)" = "$writer_checkout"',
    'mkdir "$writer_lease_dir"',
    'test -z "$(git status --porcelain)"',
    'git fetch --prune origin',
    "git show-ref --verify --quiet 'refs/remotes/origin/feat/thing'",
    "git switch 'feat/thing'",
    "git merge --ff-only 'origin/feat/thing'",
    "test \"$(git rev-parse 'feat/thing')\" = \"$(git rev-parse 'origin/feat/thing')\"",
    "git switch -c 'feat/thing-s3' 'feat/thing'",
    'npm run dev',
  ];
  const positions = routeCommands.map((command) => prompt.indexOf(command));
  assert.ok(positions.every((position) => position >= 0));
  assert.ok(positions.every((position, index) => index === 0 || positions[index - 1] < position));
  assert.match(prompt, /^git fetch --prune origin$/m);
  assert.doesNotMatch(prompt, /^git fetch origin$/m);
  assert.match(prompt, /POSIX-safe single-quote escaping/i);
  assert.match(prompt, /recorded checkout paths/i);
  assert.match(prompt, /trap 'writer_cleanup_route' EXIT/);
  assert.doesNotMatch(prompt, /EXIT HUP INT TERM/);
  assert.match(prompt, /rm -f "\$writer_lease_dir\/owner"/);
  const routeCleanup = prompt.slice(prompt.indexOf('writer_cleanup_route()'));
  const routeStatus = routeCleanup.indexOf('writer_status=$?');
  const routeDisable = routeCleanup.indexOf('trap - EXIT');
  const routeOwned = routeCleanup.indexOf('[ "$writer_lease_created" -eq 1 ]');
  const routeRemove = routeCleanup.indexOf('rm -f "$writer_lease_dir/owner"');
  const routeExit = routeCleanup.indexOf('exit "$writer_status"');
  assert.ok(routeStatus < routeDisable && routeDisable < routeOwned && routeOwned < routeRemove && routeRemove < routeExit);
  const stageBranch = prompt.indexOf("git switch -c 'feat/thing-s3' 'feat/thing'");
  const disableTrap = prompt.lastIndexOf('trap - EXIT');
  const app = prompt.indexOf('npm run dev');
  assert.ok(stageBranch < disableTrap && disableTrap < app);
  assert.match(resolve, /inspect.*status.*active tasks/i);
  assert.match(resolve, /serialize writers/i);
  assert.match(resolve, /index changes/i);
  assert.match(resolve, /branch changes/i);
  assert.match(resolve, /names do not imply ownership/i);
  assert.match(resolve, /unowned/i);
  assert.match(resolve, /foreign changes/i);
  assert.match(resolve, /concurrent ownership is unknown/i);
  assert.match(resolve, /stop before switching branches/i);
  assert.match(merge, /recheck.*after switching/i);
  assert.match(merge, /stop if foreign or unowned changes appear/i);
  assert.match(merge, /immediately before `gh pr merge`/i);
  assert.match(merge, /immediately before `git switch`/i);
});
