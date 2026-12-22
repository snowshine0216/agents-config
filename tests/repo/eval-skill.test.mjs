// Content checks for skills/eval. Plan: docs/plans/2026-12-22-eval-skill.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { descriptionOf, validateManifest } from '../../scripts/trust-loop/skill-catalog.mjs';
import { ROOT, SKILL, UPSTREAM, missingLinks, missingPaths, read, readSkill, walk, linksIn, pathsIn, rel } from './eval-skill-helpers.mjs';

const PIN = '80d5f7b0127c7572ed9e9339937adbfd7240ffeb';
const SPECIALISTS = ['build-review-interface', 'error-discovery', 'eval-audit', 'evaluate-rag',
  'generate-synthetic-data', 'validate-evaluator', 'write-code-eval', 'write-judge-prompt'];
const GUIDES = ['choosing-evals', 'error-analysis-and-rubrics', 'judges', 'agents-and-traces']
  .map((n) => `references/guide/${n}.md`);
const OURS = ['SKILL.md', 'references/contracts.md', ...GUIDES];
const sourceOf = (file) => {
  if (file === 'LICENSE') return file;
  if (file === 'review-loop.md') return 'skills/error-discovery/review-loop.md';
  return `skills/${file.slice(0, -3)}/SKILL.md`;
};
const manifest = () => JSON.parse(readSkill('references/upstream/manifest.json'));
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

test('upstream copies are pinned and match their recorded hashes', () => {
  const { commit, repository, files } = manifest();
  assert.equal(commit, PIN);
  assert.equal(repository, 'https://github.com/ai-evals-course/evals-skills');
  const expected = [...SPECIALISTS.map((n) => `${n}.md`), 'review-loop.md', 'LICENSE'].sort();
  assert.deepEqual(files.map((f) => f.file).sort(), expected);
  assert.deepEqual(walk(UPSTREAM).map((p) => basename(p)).sort(), [...expected, 'manifest.json'].sort());
  for (const f of files) assert.equal(sha(join(UPSTREAM, f.file)), f.sha256, f.file);
  for (const f of files) assert.equal(f.source, sourceOf(f.file), f.file);
});

test('only the top-level file is named SKILL.md', () => {
  const found = walk(SKILL).filter((p) => basename(p) === 'SKILL.md').map(rel);
  assert.deepEqual(found, ['SKILL.md']);
});

const siblingsIn = (text) => [...text.matchAll(/`((?:eval|evals|evaluate|write|validate|error|generate|build)-[a-z-]+)`/g)]
  .map((m) => m[1]).concat(SPECIALISTS.filter((n) => new RegExp(`(?<![\\w-])${n}(?![\\w-])`).test(text)));
const mapRow = (skill, name) => skill.split('\n').find((l) => l.startsWith(`| \`${name}\` |`));

test('every sibling name used upstream is mapped in SKILL.md to a local file', () => {
  const used = new Set(walk(UPSTREAM).filter((p) => p.endsWith('.md')).flatMap((p) => siblingsIn(read(p))));
  assert.ok(used.size >= 6, `only ${used.size} sibling names found`);
  const skill = readSkill('SKILL.md');
  for (const name of new Set([...used, ...SPECIALISTS, 'evals-start'])) {
    const row = mapRow(skill, name);
    assert.ok(row, `${name} has no map row`);
    const [target] = linksIn(row);
    assert.ok(target && existsSync(join(SKILL, target)), `${name} does not resolve`);
    if (name !== 'evals-start') assert.equal(target, `references/upstream/${name}.md`);
  }
});

test('every relative link and local path resolves', () => {
  const files = [...OURS.map((p) => join(SKILL, p)), ...walk(UPSTREAM).filter((p) => p.endsWith('.md'))];
  const count = files.reduce((n, f) => n + linksIn(read(f)).length + pathsIn(read(f)).length, 0);
  assert.ok(count >= 20, `only ${count} links and paths found`);
  assert.deepEqual(files.flatMap(missingLinks), []);
  assert.deepEqual(OURS.flatMap((p) => missingPaths(join(SKILL, p))), []);
});

test('SKILL.md is short and triggers on eval words', () => {
  const skill = readSkill('SKILL.md');
  assert.ok(skill.split('\n').length < 200);
  assert.match(skill, /^---\nname: eval\n/);
  assert.doesNotMatch(skill, /disable-model-invocation/);
  const description = descriptionOf(skill);
  assert.ok(description.length > 0 && description.length <= 400, `${description.length} characters`);
  for (const word of [/\beval\b/i, /\bevals\b/i, /\bevaluate\b/i, /评测/, /not for JavaScript eval\(\)/i]) assert.match(description, word);
  for (const phrase of [/SKILL\.md wins/, /explicit yes/, /Can I trust these evals/, /Phoenix/]) assert.match(skill, phrase);
});

test('every script SKILL.md names exists, with exact commands for the four skill scripts', () => {
  const skill = readSkill('SKILL.md');
  const named = [...new Set([...skill.matchAll(/(?<![\w-])([a-z][a-z-]*\.mjs)/g)].map((m) => m[1]))];
  const exists = (name) => ['scripts', 'templates/node', 'templates/node/stubs'].some((dir) => existsSync(join(SKILL, dir, name)));
  assert.deepEqual(named.filter((name) => !exists(name)), []);
  for (const script of ['inspect', 'check-plan', 'scaffold', 'check-suite']) {
    assert.match(skill, new RegExp(`node ~/\\.agents/skills/eval/scripts/${script}\\.mjs`), script);
  }
  assert.match(skill, /scaffold\.mjs --project \S+ --digest \S+ </);
  assert.doesNotMatch(skill, /No helper scripts exist|by hand/);
  for (const phrase of [/approved\.json/, /new explicit yes/, /not the current code/]) assert.match(skill, phrase);
});

test('the gate covers the new code', () => {
  const tracked = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'skills/eval'], { cwd: ROOT, encoding: 'utf8' }).stdout;
  for (const file of walk(SKILL).filter((p) => p.endsWith('.mjs'))) assert.ok(tracked.includes(`skills/eval/${rel(file)}`), rel(file));
  assert.match(read(join(ROOT, 'Makefile')), /static-check\.mjs \$\$\(git ls-files [^\n]*'skills\/\*'/);
  const adapter = JSON.parse(read(join(ROOT, '.trust-loop/adapter.json')));
  assert.ok(adapter.capabilities.some((c) => c.paths.includes('skills/**')));
});

test('Codex may invoke the skill implicitly', () => {
  assert.match(readSkill('agents/openai.yaml'), /allow_implicit_invocation:\s*true/);
});

test('catalog lists eval as auto', () => {
  const catalog = JSON.parse(read(join(ROOT, 'docs/agents/skill-catalog.json')));
  assert.deepEqual(validateManifest(catalog), []);
  assert.deepEqual(catalog.skills.eval, { codex: 'auto', claude: 'auto' });
});

test('git tracks the skill folder but still ignores junk and secrets inside it', () => {
  const ignored = (path) => spawnSync('git', ['check-ignore', '-q', '--no-index', path], { cwd: ROOT }).status === 0;
  for (const path of ['SKILL.md', ...OURS, 'references/upstream/LICENSE']) assert.equal(ignored(`skills/eval/${path}`), false, path);
  for (const path of ['.DS_Store', '.env', 'references/.DS_Store']) assert.equal(ignored(`skills/eval/${path}`), true, path);
});

test('guides credit the course and the old pin file is gone', () => {
  for (const guide of GUIDES) assert.match(readSkill(guide), /Marina Wyss/);
  assert.equal(existsSync(join(ROOT, 'docs/eval-upstream-pin.md')), false);
});

const COMMITTED = ['recordings/', 'judges/', 'labels.jsonl', 'results/'];
const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to));

test('the plan layout and SKILL.md step 5 list the same suite data', () => {
  const layout = between(read(join(ROOT, 'docs/plans/2026-12-22-eval-skill.md')), '### What lands in the target project', '### Rubrics');
  const step = between(readSkill('SKILL.md'), '### 5. Build', '### 6.');
  for (const name of COMMITTED) assert.ok(layout.includes(name) && step.includes(name), name);
});

test('guides keep the meanings of the course notes', () => {
  const expected = {
    'error-analysis-and-rubrics': [/decided wrongly/, /wrong evidence/, /skipped or botched/, /claimed success/],
    judges: [/inherits/],
    'agents-and-traces': [/whole history/, /told to wait/, /order number/, /when to stop/, /task spec/, /does not match/,
      /clarification/, /stopping too early/, /unneeded actions divided by all actions/i, /divided by decidable/],
    'choosing-evals': [/experts label first/],
  };
  for (const [name, phrases] of Object.entries(expected)) {
    const text = readSkill(`references/guide/${name}.md`);
    for (const phrase of phrases) assert.match(text, phrase, name);
  }
});
