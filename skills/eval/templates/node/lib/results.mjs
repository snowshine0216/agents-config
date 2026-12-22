// Shape of one result line.
import { ID, isObject } from './files.mjs';

export const VERDICTS = ['PASS', 'FAIL', 'UNPROVEN'];
export const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export const text = (v) => typeof v === 'string' && v !== '';
export const id = (v) => typeof v === 'string' && ID.test(v);
export const time = (v) => typeof v === 'string' && TIME.test(v) && !Number.isNaN(Date.parse(v));
const number = (v) => v === null || (Number.isFinite(v) && v >= 0);
const money = (v) => v === null || (exactly(v, ['amount', 'currency']) && v.amount !== null && number(v.amount)
  && /^[A-Z]{3}$/.test(v.currency));
const exactly = (v, keys) => isObject(v) && Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));

const versions = (v) => exactly(v, ['code', 'prompt', 'model', 'settings']) && Object.values(v).every(text);
const usage = (v) => exactly(v, ['inputTokens', 'outputTokens', 'latencyMs', 'cost'])
  && [v.inputTokens, v.outputTokens, v.latencyMs].every(number) && money(v.cost);
const judge = (v) => exactly(v, ['model', 'promptVersion', 'reasoning']) && Object.values(v).every(text);

const FIELDS = {
  run: id, case: id, failureMode: id, trial: (v) => Number.isInteger(v) && v >= 1,
  verdict: text, reason: text, evaluator: (v) => ['code', 'human', 'judge'].includes(v), rubricVersion: text,
  trace: (v) => v === null || id(v), mode: (v) => v === 'replay' || v === 'live', versions, usage, at: time,
};

// Field names that are missing, wrong or unknown. The verdict value is checked separately.
export const resultFaults = (r, run) => [
  ...Object.keys(FIELDS).filter((k) => !FIELDS[k](r[k])),
  ...Object.keys(r).filter((k) => !Object.hasOwn(FIELDS, k) && k !== 'judge'),
  ...(Object.hasOwn(r, 'judge') && (r.evaluator !== 'judge' || !judge(r.judge)) ? ['judge'] : []),
  ...(r.run === run ? [] : ['run']),
];
