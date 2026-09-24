import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const read = (path) => readFileSync(resolve(root, path), 'utf8');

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
  assert.match(prompt, /switch to and verify the recorded integration branch/i);
  assert.match(prompt, /create\s+and switch to the next stage branch from that exact ref/i);
  assert.match(prompt, /recorded integration branch/i);
  assert.match(prompt, /literal routing commands before the app command/i);
  const routeCommands = [
    'git status --short',
    'git switch feat/thing',
    'test "$(git branch --show-current)" = "feat/thing"',
    'git switch -c feat/thing-s3 feat/thing',
    'npm run dev',
  ];
  const positions = routeCommands.map((command) => prompt.indexOf(command));
  assert.ok(positions.every((position) => position >= 0));
  assert.ok(positions.every((position, index) => index === 0 || positions[index - 1] < position));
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
});
