import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (relativePath) => readFileSync(path.join(root, relativePath), 'utf8');
const parseSkill = (relativePath) => {
  const source = read(relativePath);
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `${relativePath} needs frontmatter`);
  return { frontmatter: match[1], body: match[2] };
};
const hasClauses = (source, clauses) => {
  for (const clause of clauses) assert.match(source, clause);
};

test('Wayfinder hands engineering destinations to implementation-plan', () => {
  const wayfinder = parseSkill('skills/wayfinder/SKILL.md');
  const readiness = read('skills/wayfinder/references/implementation-readiness.md');

  assert.match(wayfinder.frontmatter, /^name: wayfinder$/m);
  hasClauses(wayfinder.body, [
    /engineering implementation/i,
    /implementation-plan/,
    /references\/implementation-readiness\.md/,
    /decision map is not an implementation-ready plan/i,
  ]);
  hasClauses(readiness, [
    /requirements.*accepted decisions.*user corrections/is,
    /prototype behaviors.*production journeys.*stage ownership/is,
    /map resolved.*code merged.*live evidence captured.*user accepted/is,
    /stop after the planning handoff/i,
  ]);
});

test('plan template requires numbered work items and both reviews beyond A/E', () => {
  const template = read('templates/plan-template.md');

  hasClauses(template, [
    /## Numbered work items \(required\)/,
    /implementation-plan\/v1/,
    /cold implementer review/i,
    /cross-stage contract review/i,
    /A\/E tables do not replace numbered work items/i,
    /open-material.*blocks implementation/i,
  ]);
});

test('implement executes one approved active packet and stops without committing', () => {
  const implementation = parseSkill('skills/implement/SKILL.md');

  assert.match(implementation.frontmatter, /^name: implement$/m);
  hasClauses(implementation.body, [
    /one approved active stage/i,
    /work-item IDs/i,
    /requirement IDs/i,
    /owned paths/i,
    /named RED.*GREEN tests/is,
    /non-goals/i,
    /return.*unresolved.*planning gap/is,
    /terminal stop/i,
    /never start a second stage/i,
    /parent.*commit/i,
  ]);
  assert.doesNotMatch(implementation.body, /Commit your work to the current branch\./);
});

test('implementation entry does not require the final closure gate', () => {
  const implementation = parseSkill('skills/implement/SKILL.md').body;

  assert.doesNotMatch(implementation, /execute the exact read-only gate[\s\S]*before code work/i);
  hasClauses(implementation, [
    /approved packet[\s\S]*structural readiness checker/is,
    /cold-implementer review[\s\S]*cross-stage review[\s\S]*user plan approval/is,
    /expected branch[\s\S]*model[\s\S]*start-stage receipt/is,
    /stage closure gate hook[\s\S]*later consumers/is,
    /must not execute[\s\S]*final closure gate[\s\S]*before code work/is,
  ]);
});

test('ordinary non-stage compatibility does not require a staged packet declaration', () => {
  const implementation = parseSkill('skills/implement/SKILL.md').body;
  const shipGate = read('skills/ship/workflow/07-plan-completion.md');

  assert.match(implementation, /ordinary non-stage[\s\S]*no active-stage packet[\s\S]*without[\s\S]*(?:packet|gate)/i);
  assert.match(shipGate, /ordinary non-stage[\s\S]*no plan[\s\S]*skip[\s\S]*silently[\s\S]*without[\s\S]*explicit caller declaration/i);
});

test('staged Ship follows its declared route and preserves foreign work', () => {
  const workflow = (name) => read(`skills/ship/workflow/${name}.md`);
  const links = [
    [workflow('04-test-bootstrap'), /staged[\s\S]*10-version-bump[\s\S]*ordinary[\s\S]*05-run-tests/is],
    [workflow('12-todos'), /staged[\s\S]*05-run-tests[\s\S]*ordinary[\s\S]*13-commit/is],
    [workflow('06-coverage-audit'), /staged[\s\S]*08-pre-landing-review[\s\S]*ordinary[\s\S]*07-plan-completion/is],
    [workflow('09-adversarial-review'), /staged[\s\S]*07-plan-completion[\s\S]*ordinary[\s\S]*10-version-bump/is],
    [workflow('07-plan-completion'), /staged[\s\S]*13-commit[\s\S]*ordinary[\s\S]*08-pre-landing-review/is],
  ];
  for (const [source, pattern] of links) assert.match(source, pattern);
  assert.match(workflow('01-preflight'), /staged[\s\S]*packet-owned paths[\s\S]*hunks[\s\S]*preserve[\s\S]*foreign/is);
  assert.match(workflow('05-run-tests'), /staged baseline[\s\S]*resolved[\s\S]*separate temporary worktree/is);
  for (const name of ['06-coverage-audit', '08-pre-landing-review', '09-adversarial-review']) {
    assert.match(workflow(name), /staged[\s\S]*packet-owned paths[\s\S]*hunks/is);
  }
  assert.doesNotMatch(workflow('06-coverage-audit'), /Every bug fix[\s\S]{0,1200}stashing the fix temporarily/i);
});

test('Ship avoids destructive baselines and uses PR body files', () => {
  const runTests = read('skills/ship/workflow/05-run-tests.md');
  const createPr = read('skills/ship/workflow/15-create-pr.md');

  hasClauses(runTests, [
    /staged[\s\S]*separate temporary worktree[\s\S]*resolved base/is,
    /ordinary non-stage[\s\S]*separate temporary worktree[\s\S]*resolved base/is,
    /exact base[\s\S]*head/is,
    /remove only[\s\S]*recorded temporary worktree/is,
  ]);
  assert.doesNotMatch(runTests, /git stash|git checkout|git reset/i);

  hasClauses(createPr, [
    /temporary[\s\S]*(?:body|description) file/is,
    /gh pr create[\s\S]*--body-file/is,
    /glab mr create[\s\S]*(?:--description-file|--description "\$\(cat)/is,
    /cleanup[\s\S]*explicit[\s\S]*temporary/is,
  ]);
  assert.doesNotMatch(createPr, /--body "\$BODY"|--description "\$BODY"/);
});

test('handoff binds one explicit path, truthful state, evidence, merge, and milestone', () => {
  const handoff = parseSkill('skills/handoff/SKILL.md');
  const template = read('templates/handoff-template.md');

  hasClauses(handoff.body, [
    /one explicit workstream handoff path/i,
    /open.*closed.*transition-repair/is,
    /evidence.*path.*SHA/is,
    /merge.*source.*target.*SHA/is,
    /next milestone.*verbatim/is,
    /\.\.\/\.\.\/templates\/handoff-template\.md/,
  ]);
  assert.doesNotMatch(handoff.body, /~\/\.claude/);
  assert.doesNotMatch(handoff.body, /most recent file matching/i);
  hasClauses(template, [
    /Handoff path:/,
    /Status: `open \| closed \| transition-repair`/,
    /Evidence receipts.*path.*SHA/is,
    /Merge receipt.*source.*target.*SHA/is,
    /Next milestone \(verbatim\)/,
    /Transition repair/i,
  ]);
});
