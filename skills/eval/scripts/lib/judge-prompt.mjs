// Fill the judge prompt for one failure mode from its rubric. Everything from files is data, never code.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, readJsonl } from '../../templates/node/lib/files.mjs';
import { currentLabels, isBlocked, labelCounts } from '../../templates/node/lib/labels.mjs';
import { byTrace, rootOf } from '../../templates/node/lib/traces.mjs';
import { TEMPLATES } from './suite-files.mjs';

// One line of JSON with no angle brackets, so no value can end its block or look like a marker or placeholder.
const HIDE = { '<': '\\u003c', '>': '\\u003e', '{{': '{\\u007b', __: '_\\u005f' };
const encode = (value) => JSON.stringify(value ?? null).replace(/<|>|\{\{|__/g, (found) => HIDE[found]);
// Owner text stays readable; only the block markers and the output slot are broken up.
const plain = (text) => String(text).replace(/\s+/g, ' ').trim().replace(/<<</g, '< < <').replace(/>>>/g, '> > >')
  .replace(/__OUTPUT_JSON__/g, 'OUTPUT_JSON');
const squash = (text) => String(text).replace(/\s+/g, ' ').trim().toLowerCase();

const outputsOf = (suite, evals) => {
  const events = [...suite.recordings, ...listFiles(join(evals, 'labelled'), '.jsonl').flatMap((p) => readJsonl(p))];
  return new Map([...byTrace(events)].map(([trace, own]) => {
    const root = rootOf(own);
    const end = own.find((e) => e.event === 'end' && e.span === root?.span);
    return [trace, { input: root?.input, output: end?.output }];
  }));
};

// Traces held out from the prompt: any dev or test label or judge line for this failure mode, whatever its version.
const heldOut = (suite, id) => new Set([...suite.labels.filter((l) => l.failureMode === id), ...(suite.judges.get(id) ?? [])]
  .filter((l) => l.split === 'dev' || l.split === 'test').map((l) => l.trace));

const leaves = (value) => (value !== null && typeof value === 'object' ? Object.values(value).flatMap(leaves) : [value]);

// The same text, or for longer texts one inside the other.
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 20 && (a.includes(b) || b.includes(a)));
const leaked = (example, traces) => {
  const text = squash(example);
  return traces.some((t) => t.output !== undefined
    && [JSON.stringify(t.output), ...leaves(t.output)].some((part) => same(squash(part), text)));
};

const rubricExample = ([label, borderline, output, why]) =>
  `Example (${label}${borderline === 'yes' ? ', borderline' : ''})\n<<<DATA\n${encode({ output, why })}\nDATA>>>`;
const traceExample = ({ label, trace }) =>
  `Example (${label}, from a labelled trace)\n<<<DATA\n${encode(trace)}\nDATA>>>`;

const traceProblem = (id, { current, held, outputs }) => {
  const found = current.get(id);
  if (held.has(id) || found?.split !== 'train' || !found.label) return `trace ${id}: only a train trace with an agreed label may be an example`;
  const output = outputs.get(id)?.output;
  if (output === undefined) return `trace ${id}: it has no recorded output to show as a train example`;
  const out = [...held].map((other) => outputs.get(other)).filter(Boolean);
  return leaked(JSON.stringify(output), out) ? `trace ${id}: its output is also the output of a dev or test trace` : null;
};

const problemsOf = (context) => {
  const { mode, rubric, counts, ids, held, outputs } = context;
  if (!mode) return ['no such failure mode'];
  if (mode.evaluator.type !== 'judge') return [`${mode.id} is not a judge evaluator`];
  if (!rubric || rubric.problems.length) return [`the rubric is incomplete: ${rubric?.problems.join('; ') ?? 'the file is missing'}`];
  if (isBlocked(counts)) return [`blocked: ${counts.pass} PASS and ${counts.fail} FAIL human labels, needs 20 of each`];
  const out = [...held].map((id) => outputs.get(id)).filter(Boolean);
  return [
    ...rubric.content.examples.filter((row) => leaked(row[2], out))
      .map((row) => `the rubric example "${row[2].slice(0, 60)}" is the output of a dev or test trace`),
    ...ids.map((id) => traceProblem(id, context)).filter(Boolean),
  ];
};

const fill = (suite, { mode, rubric, current, outputs, ids }) => {
  const { definition, pass, fail, edgeCases, ignore, examples } = rubric.content;
  const fields = { app: `${plain(suite.plan.capability.name)}: ${plain(suite.plan.capability.description)}`,
    name: plain(mode.name), definition: plain(definition), pass: plain(pass), fail: plain(fail),
    edgeCases: edgeCases.split('\n').map(plain).join('\n'), ignore: ignore.split('\n').map(plain).join('\n'),
    examples: [...examples.map(rubricExample),
      ...ids.map((id) => traceExample({ label: current.get(id).label, trace: outputs.get(id) }))].join('\n\n') };
  // One pass over the template only: text that looks like a placeholder stays text.
  return readFileSync(join(TEMPLATES, 'judge-prompt.md'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key]);
};

export const judgePrompt = (suite, evals, failureMode, ids) => {
  const mode = suite.plan.failureModes.find((m) => m.id === failureMode);
  const rubric = suite.rubrics.get(failureMode);
  const current = currentLabels(suite.labels, failureMode, rubric?.version);
  const context = { mode, rubric, current, ids, counts: labelCounts(current), held: heldOut(suite, failureMode),
    outputs: outputsOf(suite, evals) };
  const refused = problemsOf(context);
  if (refused.length) return { refused };
  const prompt = fill(suite, context);
  return { prompt, promptVersion: createHash('sha256').update(prompt).digest('hex').slice(0, 12), rubricVersion: rubric.version,
    outputSlot: '__OUTPUT_JSON__', uncheckedTraces: [...context.held].filter((id) => !context.outputs.has(id)) };
};
