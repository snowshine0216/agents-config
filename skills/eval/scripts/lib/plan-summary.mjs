// A short readable form of a valid plan, for the owner to approve.
const line = (value) => String(value).replace(/\s+/g, ' ');

const modeLine = (mode) => `- ${line(mode.name)} (${mode.id}): ${mode.evaluator.type}, ${mode.origin}. ${line(mode.evaluator.check)}`;

// What the owner approves to be written down, and where it goes.
const recordLine = ({ record, mode, platform }) => {
  if (!record.length) return 'Recorded fields: none, so nothing of an input or output is recorded';
  const sent = mode === 'platform' && platform === 'phoenix' ? ' and sent to Phoenix' : '';
  return `Recorded fields: ${record.map(line).join(', ')}. Their values are saved to files in evals/${sent}`;
};

export const planSummary = (plan, blocked) => {
  const { spend, calls, retries, requestTimeoutMs } = plan.ceilings;
  return [
    `Capability: ${line(plan.capability.name)} (${line(plan.capability.entry)})`,
    `Decision: ${line(plan.decision)}`,
    `Excluded: ${plan.exclusions.map(line).join('; ')}`,
    'Failure modes:',
    ...plan.failureModes.map(modeLine),
    `Cases: ${plan.cases.length}, controls: ${plan.controls.length}, trials: ${plan.trials}`,
    `Ceilings: ${spend.amount} ${spend.currency}, ${calls} calls, ${retries} retries, ${requestTimeoutMs} ms per request`,
    `Traces: ${plan.tracing.mode}; read so far: ${plan.errorAnalysis.tracesRead}`,
    recordLine(plan.tracing),
    `Product files to instrument: ${plan.tracing.instrument.map(line).join(', ') || 'none'}`,
    ...blocked.map((j) => `Blocked judge: ${j.failureMode} has ${j.pass} PASS and ${j.fail} FAIL labels, needs 20 of each`),
  ].join('\n');
};
