// The whole workflow on two projects: plan, scaffold, fill in, record, replay, live, report and suite check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { SCRIPTS, node, put, snapshot, tmp } from './eval-suite-helpers.mjs';
import { read, walk } from './eval-skill-helpers.mjs';
import { ROUTER_PROJECT, SQL_PROJECT } from './eval-end-to-end-projects.mjs';

const setUp = (t, spec) => {
  const project = tmp(t);
  const env = { PATH: process.env.PATH, HOME: tmp(t, 'home-') };
  Object.entries(spec.product).forEach(([path, text]) => put(project, path, text));
  const skill = (name, args, input) => node(join(SCRIPTS, name), args, { env, input, cwd: project });
  const suite = (file, args = []) => node(join(project, 'evals', file), args, { env, cwd: project });
  return { project, skill, suite };
};

const build = (spec, { project, skill }) => {
  const input = JSON.stringify(spec.plan);
  const checked = skill('check-plan.mjs', [], input);
  assert.equal(checked.code, 0, checked.stdout);
  assert.equal(skill('scaffold.mjs', ['--project', project, '--digest', checked.json.digest], input).code, 0);
  const [mode] = spec.plan.failureModes;
  put(project, `evals/evaluators/${mode.id}.mjs`, spec.check);
  put(project, 'evals/adapter.mjs', spec.adapter);
  put(project, 'evals/allow.json', JSON.stringify(spec.allow));
};

// A live run with the fake client, its traces kept as the recordings, then a replay of them.
const recordAndReplay = ({ project, suite }, replies, run) => {
  put(project, 'evals/fake-replies.json', JSON.stringify(replies));
  const live = suite('run.mjs', ['--live', '--run', run]);
  assert.equal(live.code, 0, live.stdout + live.stderr);
  mkdirSync(join(project, 'evals/recordings'), { recursive: true });
  copyFileSync(join(project, `evals/traces/${run}.jsonl`), join(project, 'evals/recordings/approved.jsonl'));
  assert.equal(suite('run.mjs', ['--run', `${run}-replay`]).code, 0);
  return [run, `${run}-replay`].map((id) => suite('report.mjs', ['--run', id]).json);
};

for (const [name, spec] of [['SQL generator', SQL_PROJECT], ['ticket router', ROUTER_PROJECT]]) {
  test(`${name}: the suite catches the defect, accepts the alternative and leaves the product alone`, (t) => {
    const ctx = setUp(t, spec);
    const product = snapshot(join(ctx.project, 'src'));
    build(spec, ctx);
    for (const report of recordAndReplay(ctx, spec.defect, 'bad')) {
      assert.deepEqual([report.verdict, report.counts.pass, report.counts.fail], ['FAIL', 1, 1], JSON.stringify(report.gaps));
    }
    for (const report of recordAndReplay(ctx, spec.valid, 'good')) {
      assert.deepEqual([report.verdict, report.counts.pass], ['PASS', 2], JSON.stringify(report.gaps));
    }
    const checked = ctx.skill('check-suite.mjs', ['--project', ctx.project]);
    assert.equal(checked.code, 0, checked.stdout);
    assert.equal(ctx.suite('metrics.mjs').code, 0);
    assert.deepEqual(snapshot(join(ctx.project, 'src')), product);
    for (const file of walk(join(ctx.project, 'evals')).filter((p) => p.endsWith('.mjs'))) {
      assert.doesNotMatch(read(file), /\.agents|skills\/eval/, file);
    }
  });
}
