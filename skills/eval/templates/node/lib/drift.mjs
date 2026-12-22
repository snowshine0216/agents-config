// What changed since the owner approved the plan. These checks make a silent edit visible.
import { canonical, digestOf } from './canonical.mjs';

const same = (a, b) => canonical(a) === canonical(b);

export const planDrift = (plan, approved) => (approved === digestOf(plan) ? [] : [{ kind: 'plan-drift',
  detail: approved ? 'plan.json is not the plan in evals/approved.json' : 'evals/approved.json is missing' }]);

// Every approved case must still be there, unchanged. Added cases are fine.
export const caseDrift = (plan, cases) => {
  const byId = new Map(cases.map((c) => [c.id, c]));
  return plan.cases.filter((c) => !byId.has(c.id) || !same(byId.get(c.id), c)).map((c) => ({ kind: 'case-drift', case: c.id,
    detail: byId.has(c.id) ? 'differs from the approved case' : 'the approved case is not in cases.jsonl' }));
};

export const controlDrift = (plan, controls) => {
  const present = new Set(controls.map(canonical));
  return plan.controls.filter((c) => !present.has(canonical(c))).map((c) => ({ kind: 'control-drift',
    detail: `the approved control ${c.id} is missing or changed` }));
};

const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().replace(/^\\#/, '#');
const bullets = (list) => list.map((item) => `- ${oneLine(item)}`).join(' ');

const approvedText = ({ definition, pass, fail, edgeCases, ignore, examples }) => ({
  definition: oneLine(definition), pass: oneLine(pass), fail: oneLine(fail), edgeCases: bullets(edgeCases), ignore: bullets(ignore),
  examples: examples.map((e) => [e.label, e.borderline ? 'yes' : 'no', oneLine(e.output), oneLine(e.why)]),
});

const fileText = ({ definition, pass, fail, edgeCases, ignore, examples }) => ({
  definition: oneLine(definition), pass: oneLine(pass), fail: oneLine(fail), edgeCases: oneLine(edgeCases), ignore: oneLine(ignore),
  examples: examples.map((row) => row.map(oneLine)),
});

// Version 0.1 is the approved text. Only a later version has no approved text to compare with.
const later = (version) => {
  const [major, minor] = String(version).split('.').map(Number);
  return major > 0 || minor > 1;
};

export const rubricDrift = (plan, rubrics) => plan.failureModes.filter((m) => {
  const found = rubrics.get(m.id);
  return Boolean(found?.version) && !later(found.version) && found.content !== undefined && !same(fileText(found.content), approvedText(m.rubric));
}).map((m) => ({ kind: 'rubric-drift', failureMode: m.id,
  detail: 'the text differs from the approved plan; raise the version above 0.1 and add a changelog row' }));
