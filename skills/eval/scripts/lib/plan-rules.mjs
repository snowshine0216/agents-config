// Cross-reference and rubric rules. Safe on any input: shape problems are reported separately.
import { rubricProblems } from '../../templates/node/lib/rubric-rules.mjs';
import { isObject, problem } from './shape.mjs';

const items = (list) => (Array.isArray(list) ? list.map((x, i) => [x, i]).filter(([x]) => isObject(x)) : []);
const values = (list) => items(list).map(([x]) => x);
const listsMode = (testCase, id) => Array.isArray(testCase.failureModes) && testCase.failureModes.includes(id);

const duplicates = (plan, key) => {
  const ids = values(plan[key]).map((x) => x.id);
  return items(plan[key]).filter(([x], n) => typeof x.id === 'string' && ids.indexOf(x.id) < n)
    .flatMap(([x, i]) => problem(`${key}.${i}.id`, `repeats the ID ${x.id}`));
};

const rubricRules = (plan) => items(plan.failureModes).flatMap(([mode, i]) => {
  const type = mode.evaluator?.type;
  if (!isObject(mode.rubric) || !['code', 'human', 'judge'].includes(type)) return [];
  return rubricProblems(mode.rubric, type).map((p) => ({ path: `failureModes.${i}.rubric.${p.path}`, message: p.message }));
});

const caseRules = (plan, known) => items(plan.cases).flatMap(([c, i]) => (Array.isArray(c.failureModes) ? c.failureModes : [])
  .filter((id) => !known.has(id))
  .flatMap((id) => problem(`cases.${i}.failureModes`, `unknown failure mode ${id}`)));

const controlRules = (plan, known) => items(plan.controls).flatMap(([control, i]) => {
  const testCase = values(plan.cases).find((c) => c.id === control.case);
  const path = `controls.${i}`;
  return [
    ...(known.has(control.failureMode) ? [] : problem(`${path}.failureMode`, 'unknown failure mode')),
    ...(testCase ? [] : problem(`${path}.case`, 'unknown case')),
    ...(testCase && known.has(control.failureMode) && !listsMode(testCase, control.failureMode)
      ? problem(`${path}.case`, 'the case does not list this failure mode') : []),
  ];
});

const caseCoverage = (plan, mode, path) => {
  const own = values(plan.cases).filter((c) => listsMode(c, mode.id));
  const needsComponent = typeof mode.component === 'string';
  return [
    ...(own.some((c) => c.level === 'outcome') ? [] : problem(path, 'has no outcome case')),
    ...(!needsComponent || own.some((c) => c.level === 'component' && c.component === mode.component)
      ? [] : problem(`${path}.component`, `has no component case for ${mode.component}`)),
  ];
};

const neighbours = (plan, mode, path) => {
  const cases = (expect) => values(plan.controls)
    .filter((c) => c.failureMode === mode.id && c.expect === expect).map((c) => c.case);
  return cases('FAIL').some((c) => cases('PASS').includes(c)) ? []
    : problem(path, 'needs a FAIL control and a PASS control on the same case');
};

export const ruleProblems = (plan) => {
  const known = new Set(values(plan.failureModes).map((m) => m.id));
  return [
    ...['failureModes', 'cases', 'controls'].flatMap((key) => duplicates(plan, key)),
    ...rubricRules(plan),
    ...caseRules(plan, known),
    ...controlRules(plan, known),
    ...items(plan.failureModes).flatMap(([mode, i]) => [
      ...caseCoverage(plan, mode, `failureModes.${i}`), ...neighbours(plan, mode, `failureModes.${i}`)]),
  ];
};

export const blockedJudges = (plan) => plan.failureModes.filter((m) => m.evaluator.type === 'judge')
  .map((m) => ({ failureMode: m.id, ...m.evaluator.humanLabels }))
  .filter((j) => j.pass < 20 || j.fail < 20);
