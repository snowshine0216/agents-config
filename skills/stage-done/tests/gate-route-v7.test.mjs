import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');

test('v7 stage closure reviews owner evidence and ready gate before Ship and PR', () => {
  const sequence = read('skills/stage-done/SKILL.md');
  const resolve = read('skills/stage-done/references/resolve.md');
  const verify = read('skills/stage-done/references/verify.md');
  assert.match(sequence, /v7 defers PR resolution[\s\S]*exact read-only packet gate[\s\S]*Ship creates or verifies/i);
  assert.match(resolve, /desk-stage-packet\/v5[\s\S]*defer this PR query and Ship invocation until steps 1–4 complete/);
  assert.match(verify, /six actual owner messages[\s\S]*aggregate owner acceptance[\s\S]*owner-account comment/);
});

test('v7 repeats comment and installation checks before merge', () => {
  const merge = read('skills/stage-done/references/merge.md');
  const verify = read('skills/stage-done/references/verify.md');
  assert.match(verify, /literal read-only `step13Hook\.argv`[\s\S]*again immediately before merge/);
  assert.match(merge, /re-fetch the owner comment[\s\S]*installation-tree byte blocks merge/i);
});

test('v7 closure orders preview, aggregate acceptance, comment, receipt, ready gate', () => {
  const verify = read('skills/stage-done/references/verify.md');
  const route = verify.slice(verify.indexOf('For v7, display'));
  const markers = [
    'six actual owner messages', 'draft receipt', 'blocked preview',
    '## One confirmation', 'aggregate owner acceptance',
    'owner-account comment', 'final ignored receipt', '## Final packet gate',
  ];
  let cursor = -1;
  for (const marker of markers) {
    const position = route.indexOf(marker, cursor + 1);
    assert.ok(position > cursor, `${marker} must follow the previous closure step`);
    cursor = position;
  }
});

test('v7 workflow invokes the read-only helper before push, PR, and merge', () => {
  const boundaries = [
    ['skills/ship/workflow/14-push.md', 'git -c push.followTags=false push'],
    ['skills/ship/workflow/15-create-pr.md', '## Existing PR'],
    ['skills/stage-done/references/merge.md', 'Merge the exact open stage PR once'],
  ];
  for (const [file, boundary] of boundaries) {
    const source = read(file);
    const helper = source.includes('step13Hook.argv')
      ? source.indexOf('step13Hook.argv') : source.indexOf('rerun the literal read-only helper');
    const operation = source.indexOf(boundary);
    assert.ok(helper >= 0 && operation > helper, `${file} must run helper before ${boundary}`);
  }
});
