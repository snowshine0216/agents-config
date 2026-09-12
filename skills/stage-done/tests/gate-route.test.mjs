import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (relative) => readFileSync(path.join(repoRoot, relative), 'utf8');
const matches = (source, patterns) => patterns.forEach((pattern) => assert.match(source, pattern));

test('plan packet defines an executable typed gate hook without shell inference', () => {
  const template = read('templates/plan-template.md');
  matches(template, [
    /packet gate hook[\s\S]*literal argv[\s\S]*cwd/is,
    /contract path[\s\S]*(?:receipt path|evidence root)/is,
    /expected[\s\S]*schema[\s\S]*status[\s\S]*plan[\s\S]*packet[\s\S]*contract[\s\S]*digest/is,
    /no shell string|never infer a command/i,
  ]);
});

test('staged Ship orders approved mutations before final evidence and typed gate', () => {
  const ship = read('skills/ship/SKILL.md');
  const planGate = read('skills/ship/workflow/07-plan-completion.md');
  const release = ['10-version-bump.md', '11-changelog.md', '12-todos.md']
    .map((name) => read(`skills/ship/workflow/${name}`)).join('\n');
  const commit = read('skills/ship/workflow/13-commit.md');

  matches(ship, [
    /staged route[\s\S]*10[\s\S]*11[\s\S]*12[\s\S]*5[\s\S]*6[\s\S]*8[\s\S]*9[\s\S]*7[\s\S]*13/is,
    /ordinary non-stage[\s\S]*0[^\n]*15/is,
  ]);
  matches(release, [/staged workflow[\s\S]*approved owned path/is, /unowned[\s\S]*skip/is]);
  matches(planGate, [
    /execute the packet's exact read-only gate/i,
    /literal argv[\s\S]*cwd/is,
    /nonzero[\s\S]*typed issues[\s\S]*block/is,
  ]);
  matches(commit, [
    /post-gate change[\s\S]*invalidates[\s\S]*ownership amendment/is,
    /rerun[\s\S]*tests[\s\S]*reviews[\s\S]*visual[\s\S]*user acceptance/is,
  ]);
});

test('stage-done binds the hook at resolution and invokes the typed gate before merge', () => {
  const stageDone = read('skills/stage-done/SKILL.md');
  const resolve = read('skills/stage-done/references/resolve.md');
  const verify = read('skills/stage-done/references/verify.md');

  matches(stageDone, [/exact read-only packet gate[\s\S]*typed result/is, /nonzero[\s\S]*issues[\s\S]*block/is]);
  matches(resolve, [/literal argv[\s\S]*cwd[\s\S]*contract path[\s\S]*receipt path/is, /validate[\s\S]*gate hook[\s\S]*before evidence/i]);
  matches(verify, [
    /invoke[\s\S]*exact gate[\s\S]*after[\s\S]*user acceptance[\s\S]*before merge/is,
    /seven flattened[\s\S]*personalInstallationDigest[\s\S]*rootSessionId[\s\S]*transitionReceiptPath/is,
    /user acceptance[\s\S]*evidenceSha256[\s\S]*checkpoint[\s\S]*handoff/is,
    /host-provided[\s\S]*null[\s\S]*operator-attested[\s\S]*user-message/is,
    /post-gate change[\s\S]*ownership amendment[\s\S]*tests[\s\S]*reviews[\s\S]*visual[\s\S]*acceptance/is,
  ]);
});

test('pre-merge checkpoint is external evidence and only post-merge handoff reaches integration', () => {
  const stageDone = read('skills/stage-done/SKILL.md');
  const handoff = read('skills/stage-done/references/handoff-refresh.md');

  assert.match(stageDone, /pre-merge checkpoint[\s\S]*merge[\s\S]*post-merge handoff/is);
  matches(handoff, [
    /pre-merge checkpoint[\s\S]*evidence root[\s\S]*write[\s\S]*hash[\s\S]*read back[\s\S]*before merge/is,
    /checkpoint[\s\S]*never[\s\S]*stag(?:e|ed)[\s\S]*commit(?:ted)?[\s\S]*push(?:ed)?/is,
    /post-merge[\s\S]*merge SHA[\s\S]*handoff-committed[\s\S]*stage[\s\S]*commit[\s\S]*push[\s\S]*reachab/is,
  ]);
});

test('stage closure distinguishes machine transition state from human handoff status', () => {
  const sources = [read('skills/stage-done/SKILL.md'), read('skills/stage-done/references/handoff-refresh.md'),
    read('skills/stage-done/references/next-prompt.md'), read('skills/handoff/SKILL.md'), read('templates/handoff-template.md')].join('\n');
  matches(sources, [/machine transition state[\s\S]*handoff-committed/is, /human handoff status[\s\S]*closed/is]);
});
