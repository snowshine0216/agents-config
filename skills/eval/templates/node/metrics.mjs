#!/usr/bin/env node
// Agreement between labelers and judge quality, always with counts. Reads only, and gives no verdict.
// Usage: node evals/metrics.mjs. PASS is the positive label. An undefined number is null with a reason.
import { realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeRows, judgeTrust } from './lib/judge.mjs';
import { byLabeler, latest } from './lib/labels.mjs';
import { loadSuite } from './lib/load.mjs';

const Z = 1.959963984540054;
const BINARY = ['PASS', 'FAIL'];
const undefinedBecause = (reason) => ({ value: null, reason });

// Wilson score interval, 95%.
const wilson = (count, total) => {
  const p = count / total;
  const scale = 1 + (Z * Z) / total;
  const centre = (p + (Z * Z) / (2 * total)) / scale;
  const half = (Z * Math.sqrt((p * (1 - p)) / total + (Z * Z) / (4 * total * total))) / scale;
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
};

export const rate = (count, total) => (total > 0
  ? { value: count / total, count, total, interval: wilson(count, total) }
  : { ...undefinedBecause('no items to divide by'), count, total, interval: null });

const share = (rows, side, label) => rows.filter((r) => r[side] === label).length / rows.length;

const kappaOf = (pairs) => {
  if (!pairs.length) return { ...undefinedBecause('no items'), total: 0 };
  const observed = pairs.filter(([a, b]) => a === b).length / pairs.length;
  const chance = BINARY.reduce((sum, label) => sum + share(pairs, 0, label) * share(pairs, 1, label), 0);
  return chance >= 1 ? { ...undefinedBecause('agreement by chance is certain: both used one label only'), total: pairs.length }
    : { value: (observed - chance) / (1 - chance), total: pairs.length };
};

// pairs: [[labelOfFirst, labelOfSecond], ...]
export const agreement = (pairs) => (pairs.flat().every((l) => BINARY.includes(l))
  ? { raw: rate(pairs.filter(([a, b]) => a === b).length, pairs.length), kappa: kappaOf(pairs) }
  : { unsupported: 'only binary PASS and FAIL labels are supported' });

// labelers: name -> (item -> label). Compared on the items both labelled.
export const labelerAgreement = (labelers) => {
  if (labelers.size > 2) return { unsupported: 'three or more labelers are not supported' };
  if (labelers.size < 2) return { unsupported: 'agreement needs two labelers' };
  const [first, second] = [...labelers.values()];
  return agreement([...first].filter(([item]) => second.has(item)).map(([item, label]) => [label, second.get(item)]));
};

const where = (rows, side, label) => rows.filter((r) => r[side] === label);
const matching = (rows, side, label) => rate(where(rows, side, label).filter((r) => r.human === r.judge).length,
  where(rows, side, label).length);

// rows: [{ human, judge }]
export const judgeMetrics = (rows) => {
  if (!rows.every((r) => BINARY.includes(r.human) && BINARY.includes(r.judge))) {
    return { unsupported: 'only binary PASS and FAIL labels are supported' };
  }
  return { tpr: matching(rows, 'human', 'PASS'), tnr: { ...matching(rows, 'human', 'FAIL'), alsoCalled: 'recall on FAIL' },
    precisionOnFail: matching(rows, 'judge', 'FAIL'), agreement: agreement(rows.map((r) => [r.human, r.judge])) };
};

const whole = (v) => Number.isInteger(v) && v >= 0;

export const trajectoryEfficiency = ({ shortest, steps }) => {
  if (!whole(shortest)) return undefinedBecause('the shortest path is unknown');
  if (!whole(steps) || steps === 0) return undefinedBecause('no steps were taken');
  return shortest > steps ? undefinedBecause('fewer steps than the shortest path: check the shortest path')
    : { value: shortest / steps, shortest, steps };
};

export const redundancy = ({ unneeded, actions }) => (whole(unneeded) && whole(actions) && actions > 0 && unneeded <= actions
  ? { value: unneeded / actions, unneeded, actions } : undefinedBecause('the counts of actions are unknown or zero'));

const splitMetrics = (rows) => Object.fromEntries(['train', 'dev', 'test'].map((split) => [split,
  judgeMetrics(rows.filter((r) => r.split === split && r.line).map((r) => ({ human: r.label, judge: r.line.verdict })))]));

// One entry for each model and prompt version that has graded this failure mode under the current rubric.
const judgesOf = (suite, failureMode, version) => {
  const verdicts = suite.judges.get(failureMode) ?? [];
  return latest(verdicts.filter((v) => v.rubricVersion === version), (v) => JSON.stringify([v.model, v.promptVersion]))
    .map(({ model, promptVersion }) => {
      const key = { failureMode, version, model, promptVersion };
      const { trusted, reasons } = judgeTrust(suite.labels, verdicts, key);
      return { model, promptVersion, rubricVersion: version, trusted, reasons,
        splits: splitMetrics(judgeRows(suite.labels, verdicts, key)) };
    });
};

export const suiteMetrics = (suite) => suite.plan.failureModes.map(({ id }) => {
  const version = suite.rubrics.get(id)?.version;
  return { failureMode: id, labelers: labelerAgreement(byLabeler(suite.labels, id, version)), judges: judgesOf(suite, id, version) };
});

const isMain = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };

if (isMain()) {
  try {
    const root = dirname(fileURLToPath(import.meta.url));
    process.stdout.write(`${JSON.stringify({ failureModes: suiteMetrics(loadSuite(root)) }, null, 2)}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ error: String(error?.message ?? error) })}\n`);
    process.exitCode = 2;
  }
}
