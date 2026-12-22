// Load the suite from disk and reject what cannot be graded.
import { statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ID, InputError, isObject, listFiles, readJson, readJsonl, readText } from './files.mjs';
import { id, text, time } from './results.mjs';
import { readRubric } from './rubric.mjs';

const ensure = (ok, message) => {
  if (!ok) throw new InputError(message);
};

const version = (v) => typeof v === 'string' && /^\d+\.\d+$/.test(v);
const verdict = (v) => v === 'PASS' || v === 'FAIL';
const split = (v) => ['train', 'dev', 'test'].includes(v);

const isEvent = (e) => (e.event === 'start' || e.event === 'end') && id(e.trace) && id(e.span) && time(e.at);
const isLabel = (l) => {
  if (![l.id, l.trace, l.failureMode].every(id) || !text(l.labeler) || !time(l.at)) return false;
  if (Object.hasOwn(l, 'withdrawn')) return l.withdrawn === true && Object.keys(l).length === 6;
  return text(l.note) && verdict(l.label) && version(l.rubricVersion) && (l.split === undefined || split(l.split));
};
const isJudgeLine = (j) => id(j.trace) && split(j.split) && verdict(j.verdict) && version(j.rubricVersion)
  && [j.reasoning, j.model, j.promptVersion].every(text) && time(j.at);

const isMode = (m) => isObject(m) && id(m.id) && ['code', 'human', 'judge'].includes(m.evaluator?.type);
const whole = (v, min) => Number.isInteger(v) && v >= min;
const isCeilings = (c) => isObject(c) && whole(c.requestTimeoutMs, 1) && whole(c.calls, 0) && whole(c.retries, 0)
  && Number.isFinite(c.spend?.amount) && c.spend.amount >= 0 && /^[A-Z]{3}$/.test(c.spend.currency);
const isTracing = (t) => ['local', 'platform'].includes(t?.mode) && Array.isArray(t.record) && t.record.every(text);
const isPlan = (p) => isObject(p) && p.schema === 'eval-plan-v1' && Array.isArray(p.failureModes) && p.failureModes.every(isMode)
  && [p.cases, p.controls].every((list) => Array.isArray(list) && list.every(isObject)) && whole(p.trials, 1) && p.trials <= 1000 && isTracing(p.tracing) && isCeilings(p.ceilings);

const isCase = (c) => id(c.id) && Array.isArray(c.failureModes) && c.failureModes.length > 0 && c.failureModes.every(id)
  && new Set(c.failureModes).size === c.failureModes.length && isObject(c.input);

const loadCases = (root) => {
  const cases = readJsonl(join(root, 'cases.jsonl'), isCase);
  ensure(new Set(cases.map((c) => c.id)).size === cases.length, 'cases.jsonl repeats a case ID');
  return cases;
};

const rubricsOf = (root, plan) => new Map(plan.failureModes.flatMap((m) => {
  const body = readText(join(root, 'rubrics', `${m.id}.md`));
  return body === null ? [] : [[m.id, readRubric(body, m.id, m.evaluator.type)]];
}));

// The digest the owner approved, or null when there is no record.
const approvedOf = (root) => {
  const path = join(root, 'approved.json');
  if (readText(path) === null) return null;
  const record = readJson(path);
  ensure(record?.schema === 'eval-approved-v1' && /^[0-9a-f]{64}$/.test(record.digest), 'approved.json is not an approval record');
  return record.digest;
};

const newestRun = (root) => listFiles(join(root, 'results'), '.jsonl')
  .map((path) => ({ path, at: statSync(path).mtimeMs }))
  .sort((a, b) => a.at - b.at || a.path.localeCompare(b.path))
  .map(({ path }) => basename(path, '.jsonl')).at(-1) ?? null;

export const loadSuite = (root) => {
  const plan = readJson(join(root, 'plan.json'));
  ensure(isPlan(plan), 'plan.json is not a usable eval-plan-v1 plan');
  return {
    plan,
    approved: approvedOf(root),
    cases: loadCases(root),
    rubrics: rubricsOf(root, plan),
    labels: readJsonl(join(root, 'labels.jsonl'), isLabel),
    judges: new Map(plan.failureModes.map((m) => [m.id, readJsonl(join(root, 'judges', `${m.id}.jsonl`), isJudgeLine)])),
    recordings: listFiles(join(root, 'recordings'), '.jsonl').flatMap((path) => readJsonl(path, isEvent)),
  };
};

export const loadRun = (root, wanted) => {
  const run = wanted ?? newestRun(root);
  ensure(run === null || ID.test(run), 'the run ID is not valid');
  const read = (dir, valid) => (run ? readJsonl(join(root, dir, `${run}.jsonl`), valid) : []);
  return { run, results: read('results'), live: read('traces', isEvent) };
};
