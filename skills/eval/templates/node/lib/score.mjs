// Turn the one result of an expected combination into a counted verdict, or a gap.
import { judgeTrust } from './judge.mjs';
import { currentLabels, withdrawn } from './labels.mjs';
import { resultFaults, VERDICTS } from './results.mjs';
import { inputProblem } from './inputs.mjs';
import { evidenceProblem, shortened, unfinished } from './traces.mjs';

const open = (kind, detail) => ({ verdict: 'UNPROVEN', gaps: [{ kind, detail }] });

const humanVerdict = (suite, result, version) =>
  currentLabels(suite.labels, result.failureMode, version).get(result.trace)?.label ?? 'UNPROVEN';

const judgeKey = (result, version) => ({ failureMode: result.failureMode, version,
  model: result.judge?.model, promptVersion: result.judge?.promptVersion });

const judged = (suite, result, version) => {
  const trust = judgeTrust(suite.labels, suite.judges.get(result.failureMode) ?? [], judgeKey(result, version));
  return trust.trusted ? null : open('judge-untrusted', `advisory only: ${trust.reasons.join('; ')}`);
};

// In replay, and for a person, the recorded output is all there was to judge.
const cutEvidence = (result, events, verdict) => verdict === 'PASS'
  && (result.mode === 'replay' || result.evaluator === 'human') && shortened(events);

// A replayed PASS needs the whole input of the case: a recording that lacks part of it may be of an older case.
const unrecorded = (result, verdict, absent) => (verdict === 'PASS' && result.mode === 'replay' && absent.length
  ? `the recorded input lacks or cannot confirm ${absent.join(', ')}: name it in tracing.record and record again` : null);

const counted = (suite, result, verdict, absent) => {
  if (verdict === 'UNPROVEN') return open('unproven', result.reason);
  const events = suite.indexed[result.mode].get(result.trace);
  const failed = verdict === 'PASS' ? unfinished(events) : null;
  if (failed) return open('trace-failed', failed);
  const lacking = unrecorded(result, verdict, absent);
  if (lacking) return open('trace-input', lacking);
  return cutEvidence(result, events, verdict)
    ? open('trace-shortened', 'the recorded output was cut or has fields left out; name them in tracing.record and record again')
    : { verdict, gaps: [] };
};

const countResult = (suite, result, version, absent) => {
  if (result.evaluator === 'human' && withdrawn(suite.labels, result.failureMode, result.trace)) {
    return open('label-withdrawn', 'Conflicting labels at the same time. Labelers must label again at a later time.');
  }
  const verdict = result.evaluator === 'human' ? humanVerdict(suite, result, version) : result.verdict;
  return counted(suite, result, verdict, absent);
};

export const score = (suite, mode, result) => {
  const faults = resultFaults(result, suite.run);
  if (faults.length) return open('invalid-result', `bad fields: ${faults.join(', ')}`);
  if (!VERDICTS.includes(result.verdict)) return open('unknown-verdict', `verdict ${result.verdict}`);
  const version = suite.rubrics.get(mode.id)?.version;
  if (result.rubricVersion !== version) return open('rubric-version', `graded with ${result.rubricVersion}, current is ${version}`);
  if (result.evaluator !== mode.evaluator.type) return open('evaluator-mismatch', `the plan says ${mode.evaluator.type}`);
  const broken = evidenceProblem(suite.indexed[result.mode].get(result.trace), result.case, result.trial);
  if (broken) return open('trace-incomplete', broken);
  const testCase = suite.cases.find((c) => c.id === result.case);
  const input = inputProblem(suite.indexed[result.mode].get(result.trace), testCase);
  if (input.differs.length) return open('trace-input', `the recorded input differs from the case in ${input.differs.join(', ')}`);
  const untrusted = result.evaluator === 'judge' && result.verdict !== 'UNPROVEN' ? judged(suite, result, version) : null;
  if (untrusted) return untrusted;
  return countResult(suite, result, version, input.absent);
};
