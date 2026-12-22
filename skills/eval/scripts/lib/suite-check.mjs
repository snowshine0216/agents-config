// Everything check-suite proves, as a list of { name, status, detail }.
import { join } from 'node:path';
import { caseDrift, controlDrift, planDrift, rubricDrift } from '../../templates/node/lib/drift.mjs';
import { InputError, readJsonl } from '../../templates/node/lib/files.mjs';
import { inputProblem } from '../../templates/node/lib/inputs.mjs';
import { staleLabels } from '../../templates/node/lib/labels.mjs';
import { loadSuite } from '../../templates/node/lib/load.mjs';
import { byTrace, rootOf, shortened, traceProblems, unfinished } from '../../templates/node/lib/traces.mjs';
import { controlChecks } from './controls.mjs';
import { checkPlan } from './plan.mjs';
import { reportChecks } from './tamper.mjs';
import { statOf, walk } from './walk.mjs';

const check = (name, status, detail = '') => ({ name, status, detail });

const load = (evals) => {
  if (!statOf(evals)?.isDirectory()) throw new InputError('the project has no evals folder');
  const linked = walk(evals).find((e) => e.kind === 'link' || (e.kind === 'file' && e.stat.nlink > 1));
  if (linked) throw new InputError(`evals/${linked.path} is a link`);
  const suite = loadSuite(evals);
  const controls = suite.plan.failureModes.flatMap((m) =>
    readJsonl(join(evals, 'controls', `${m.id}.jsonl`)));
  return { suite, controls };
};

// The plan rules applied to the suite as it is now, with its current cases and controls.
const planCheck = ({ suite, controls }) => {
  const { problems } = checkPlan(JSON.stringify({ ...suite.plan, cases: suite.cases, controls }));
  return check('plan and cases', problems.length ? 'failed' : 'proven',
    problems.map((p) => `${p.path} ${p.message}`).join('; '));
};

const rubricChecks = (suite) => suite.plan.failureModes.map((m) => {
  const problems = suite.rubrics.get(m.id)?.problems ?? ['the file is missing'];
  return check(`rubric ${m.id}`, problems.length ? 'failed' : 'proven', problems.join('; '));
});

const labelCheck = (suite) => {
  const stale = staleLabels(suite.labels, suite.rubrics);
  return check('labels', stale.length ? 'unproven' : 'proven', stale.map((l) => `${l.id} is stale`).join('; '));
};

// Complete traces that still cannot give a PASS.
const unmatched = (events, cases) => {
  const testCase = cases.find((c) => c.id === rootOf(events)?.case);
  const { differs, absent } = testCase ? inputProblem(events, testCase) : { differs: [], absent: [] };
  return differs.length + absent.length ? `the recorded input does not confirm ${[...differs, ...absent].join(', ')}` : null;
};
const weak = (events, cases) => [unfinished(events), shortened(events) && 'the output was cut or has fields left out',
  unmatched(events, cases)].filter(Boolean);

const traceChecks = (suite) => {
  const traces = [...byTrace(suite.recordings)];
  const broken = traces.flatMap(([id, events]) => traceProblems(events).map((p) => `trace ${id}: ${p}`));
  const roots = traces.map(([, events]) => rootOf(events));
  const counts = suite.cases.flatMap((c) => Array.from({ length: suite.plan.trials }, (_, i) =>
    ({ pair: `${c.id} trial ${i + 1}`, n: roots.filter((r) => r?.case === c.id && r.trial === i + 1).length })));
  const extra = counts.filter((x) => x.n > 1).map((x) => `${x.pair} has ${x.n} traces`);
  const missing = counts.filter((x) => x.n === 0).map((x) => `no trace for ${x.pair}`);
  const bad = [...broken, ...extra];
  if (bad.length) return check('trace completeness', 'failed', bad.join('; '));
  const gaps = [...missing, ...traces.flatMap(([id, events]) => weak(events, suite.cases).map((w) => `trace ${id}: ${w}`))];
  return check('trace completeness', gaps.length ? 'unproven' : 'proven', gaps.join('; '));
};

const UNWATCHED = new Set(['.git', 'node_modules']);

const snapshot = (root) => walk(root, (e) => !UNWATCHED.has(e.name)).filter((e) => !UNWATCHED.has(e.name))
  .map(({ path, stat }) => `${path} ${stat.mode} ${stat.isDirectory() ? '' : stat.size} ${stat.mtimeMs}`).join('\n');

// The suite against what the owner approved.
const approvalCheck = ({ suite, controls }) => {
  const { plan, approved, cases, rubrics } = suite;
  const drift = [...planDrift(plan, approved), ...caseDrift(plan, cases), ...controlDrift(plan, controls), ...rubricDrift(plan, rubrics)];
  return check('approved plan', drift.length ? 'failed' : 'proven',
    drift.map((d) => [d.case ?? d.failureMode, d.detail].filter(Boolean).join(': ')).join('; '));
};

const runChecks = (root, loaded, approval) => {
  const { suite, controls } = loaded;
  const rubrics = rubricChecks(suite);
  const report = [approval, ...rubrics].every((r) => r.status === 'proven') ? reportChecks(root, suite)
    : [check('report', 'unproven', 'not tried until the suite matches the approved plan and every rubric is complete')];
  return [...controlChecks(root, suite, controls), ...rubrics, labelCheck(suite), traceChecks(suite), ...report];
};

export const checkSuite = (root) => {
  const loaded = load(join(root, 'evals'));
  const approval = approvalCheck(loaded);
  const plan = planCheck(loaded);
  // Without a sound plan the other checks have nothing to stand on.
  if (plan.status === 'failed') return [approval, plan];
  const before = snapshot(root);
  const checks = runChecks(root, loaded, approval);
  const same = snapshot(root) === before;
  return [approval, plan, ...checks, check('project unchanged', same ? 'proven' : 'failed', same ? '' : 'a check changed project files')];
};
