// Judge trust, computed from human labels and the judge's verdicts. Never taken from a result.
import { currentLabels, labelCounts, latest } from './labels.mjs';

const rate = (rows, label) => {
  const own = rows.filter((r) => r.label === label && r.line);
  return own.length ? own.filter((r) => r.line.verdict === label).length / own.length : null;
};

const reasonsFor = ({ counts, rows, lines, tpr, tnr }) => [
  [counts.pass >= 50, `needs 50 PASS labels with a split, has ${counts.pass}`],
  [counts.fail >= 50, `needs 50 FAIL labels with a split, has ${counts.fail}`],
  [rows.filter((r) => r.split === 'test').every((r) => r.line), 'a test trace is without a judge line'],
  [!lines.some((r) => r.line && r.line.split !== r.split), 'a judge line has a different split'],
  [tpr !== null, 'TPR has a zero denominator'],
  [tnr !== null, 'TNR has a zero denominator'],
  [tpr === null || tpr >= 0.8, `TPR on test is ${tpr}, below 0.8`],
  [tnr === null || tnr >= 0.8, `TNR on test is ${tnr}, below 0.8`],
].filter(([ok]) => !ok).map(([, reason]) => reason);

// The labelled traces with a split, each with the judge's latest line for these settings. metrics.mjs uses the same rows.
export const judgeRows = (labels, verdicts, key) => {
  const own = verdicts.filter((v) => v.model === key.model && v.promptVersion === key.promptVersion && v.rubricVersion === key.version);
  const lines = new Map(latest(own, (v) => v.trace).map((v) => [v.trace, v]));
  return [...currentLabels(labels, key.failureMode, key.version)]
    .filter(([, v]) => v.label && v.split).map(([trace, v]) => ({ ...v, trace, line: lines.get(trace) }));
};

// key: { failureMode, version, model, promptVersion }
export const judgeTrust = (labels, verdicts, key) => {
  if (!key.model || !key.promptVersion) return { trusted: false, reasons: ['the result has no judge model'], tpr: null, tnr: null };
  const rows = judgeRows(labels, verdicts, key);
  const counts = labelCounts(new Map(rows.map((r) => [r.trace, r])));
  const test = rows.filter((r) => r.split === 'test');
  const [tpr, tnr] = [rate(test, 'PASS'), rate(test, 'FAIL')];
  const reasons = reasonsFor({ counts, rows, lines: rows, tpr, tnr });
  return { trusted: reasons.length === 0, reasons, tpr, tnr, counts };
};
