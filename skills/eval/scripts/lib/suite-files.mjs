// The files a new suite gets, built from a valid plan and the templates. Plan text is data, never code.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digestOf } from '../../templates/node/lib/canonical.mjs';

export const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '../../templates');
const COPIED = ['run.mjs', 'report.mjs', 'adapter.mjs', 'trace.mjs', 'metrics.mjs',
  ...['assess', 'canonical', 'content', 'drift', 'event', 'files', 'grade', 'guard', 'inputs', 'judge', 'labels', 'live', 'load', 'replay', 'results', 'rubric', 'rubric-rules', 'score', 'traces']
    .map((name) => `lib/${name}.mjs`)];

// Only for a plan that traces to Phoenix. Other platforms have no converter.
const PHOENIX = ['phoenix.mjs', 'import-traces.mjs',
  ...['otel-attributes', 'phoenix-content', 'phoenix-export', 'phoenix-labels', 'import-write'].map((name) => `lib/${name}.mjs`)];
const copied = ({ mode, platform }) => [...COPIED, ...(mode === 'platform' && platform === 'phoenix' ? PHOENIX : [])];

const template = (path) => readFileSync(join(TEMPLATES, path), 'utf8');
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();
// A section line must not read as a heading.
const block = (text) => oneLine(text).replace(/^#/, '\\#');
const bullets = (list) => list.map((item) => `- ${oneLine(item)}`).join('\n');
const cell = (text) => oneLine(text).replace(/\|/g, '\\|');
const row = (e) => `| ${e.label} | ${e.borderline ? 'yes' : 'no'} | ${cell(e.output)} | ${cell(e.why)} |`;

export const renderRubric = (mode, date) => {
  const { owner, definition, pass, fail, edgeCases, ignore, examples } = mode.rubric;
  const fields = { id: mode.id, name: oneLine(mode.name), owner: oneLine(owner), evaluator: mode.evaluator.type, date,
    definition: block(definition), pass: block(pass), fail: block(fail),
    edgeCases: bullets(edgeCases), ignore: bullets(ignore), examples: examples.map(row).join('\n') };
  return template('rubric.md').replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key]).replace(/\n{3,}/g, '\n\n');
};

const jsonl = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

const modeFiles = (plan, mode, date) => [
  { path: `evals/rubrics/${mode.id}.md`, content: renderRubric(mode, date) },
  { path: `evals/controls/${mode.id}.jsonl`, content: jsonl(plan.controls.filter((c) => c.failureMode === mode.id)) },
  { path: `evals/evaluators/${mode.id}.mjs`, content: template('node/stubs/evaluator.mjs') },
];

const approval = (plan, date) => `${JSON.stringify({ schema: 'eval-approved-v1', digest: digestOf(plan), date }, null, 2)}\n`;

export const suiteFiles = (plan, date) => [
  { path: 'evals/approved.json', content: approval(plan, date) },
  { path: 'evals/plan.json', content: `${JSON.stringify(plan, null, 2)}\n` },
  { path: 'evals/cases.jsonl', content: jsonl(plan.cases) },
  { path: 'evals/.gitignore', content: 'traces/\nresults/\n' },
  // The fields traces and recordings may keep. Empty until the owner names them.
  { path: 'evals/allow.json', content: '[]\n' },
  ...plan.failureModes.flatMap((mode) => modeFiles(plan, mode, date)),
  ...copied(plan.tracing).map((path) => ({ path: `evals/${path}`, content: template(`node/${path}`) })),
];
