import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const stageDoneRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agentsRoot = path.resolve(stageDoneRoot, '../..');
const read = (relative) => readFileSync(path.join(agentsRoot, relative), 'utf8');
const defaultGlobalAgents = path.join(stageDoneRoot, 'tests/fixtures/global-agents.md');
const readGlobalAgents = () => readFileSync(
  path.resolve(process.env.STAGE_DONE_GLOBAL_AGENTS_PATH ?? defaultGlobalAgents),
  'utf8',
);
const matches = (source, patterns) => patterns.forEach((pattern) => assert.match(source, pattern));

test('stage closure routes all stages through one persistent checkout', () => {
  const stageDone = read('skills/stage-done/SKILL.md');
  const resolve = read('skills/stage-done/references/resolve.md');
  const merge = read('skills/stage-done/references/merge.md');
  const nextPrompt = read('skills/stage-done/references/next-prompt.md');
  const handoff = read('skills/stage-done/references/handoff-refresh.md');

  matches(stageDone, [
    /one persistent project checkout[\s\S]*planning[\s\S]*implementation[\s\S]*review[\s\S]*stage[\s\S]*subagent/is,
    /additional persistent worktree[\s\S]*explicit owner instruction/is,
  ]);
  matches(resolve, [
    /before status-sensitive branch or index operations[\s\S]*status[\s\S]*active tasks/is,
    /serialize\s+overlapping writers/is,
    /worktree names[\s\S]*do not[\s\S]*ownership/is,
  ]);
  matches(merge, [
    /switch the same checkout[\s\S]*integration branch[\s\S]*sequentially/is,
    /does not require[\s\S]*integration worktree/is,
  ]);
  matches(nextPrompt, [
    /same persistent checkout/is,
    /forbid creating another worktree[\s\S]*explicit owner instruction/is,
  ]);
  matches(handoff, [
    /persistent checkout[\s\S]*legacy `kept worktree` field[\s\S]*packet(?: already)? carries it/is,
  ]);
});

test('shared workflow and template preserve the one-checkout topology', () => {
  const globalAgents = readGlobalAgents();
  const template = read('templates/plan-template.md');

  matches(globalAgents, [
    /one persistent project checkout[\s\S]*planning[\s\S]*implementation[\s\S]*reviews[\s\S]*stages[\s\S]*subagents/is,
    /additional persistent worktree[\s\S]*explicit owner instruction/is,
  ]);
  matches(template, [
    /persistent project checkout[\s\S]*reuse this one checkout/is,
    /switch\s+stage\s+and integration branches[\s\S]*sequentially[\s\S]*same checkout/is,
    /additional persistent worktree[\s\S]*explicit owner instruction/is,
  ]);
});
