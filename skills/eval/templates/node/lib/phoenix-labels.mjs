// Turn exported annotations into labels. Only a person's PASS or FAIL on the root span of an imported
// trace becomes a label, named <failure-mode-id>-v<version>, for example wrong-join-v0.1.
// The annotation fields were checked against an export captured from Phoenix 23.2.0. Documented at:
//   https://arize.com/docs/phoenix/sdk-api-reference/rest-api/api-reference/annotations/get-span-annotations-for-a-list-of-span_ids
import { createHash } from 'node:crypto';
import { sanitize } from './content.mjs';
import { keyOf, latest, latestLabels, older } from './labels.mjs';
import { timeOf } from './phoenix-content.mjs';

const NAME = /^([a-z0-9][a-z0-9-]*)-v(\d+\.\d+)$/;

const targetProblem = (a, context) => {
  const span = context.spans.get(a.span_id);
  if (!span) return 'its span is not in the export';
  if (span.shared) return 'its span ID belongs to more than one span';
  if (!span.isRoot) return 'it is not on the root span';
  return context.traces.has(span.trace) ? null : 'its trace was not imported';
};

const nameProblem = (name, context) => {
  const [, mode, version] = NAME.exec(typeof name === 'string' ? name : '') ?? [];
  if (!mode) return 'the name has no rubric version: it must be <failure-mode-id>-v<MAJOR.MINOR>';
  if (!context.rubrics.has(mode)) return 'the name is for an unknown failure mode';
  return older(context.rubrics.get(mode).version, version) ? 'its rubric version is newer than the rubric file' : null;
};

const noteOf = (a) => sanitize({ note: a.result?.explanation }, { allow: ['note'], root: 'input', maxChars: 1000 }).content?.note;
const labelerOf = (a, context) => [a.user_id, a.metadata?.labeler, context.labeler].find((v) => typeof v === 'string' && v.trim());

const identifiable = (a) => typeof a.id === 'string' && a.id.trim()
  && typeof a.updated_at === 'string' && timeOf(a.updated_at);

const identityProblem = (a, context) => [
  () => (a.annotator_kind === 'HUMAN' ? null : 'it is not a human label'),
  () => targetProblem(a, context),
  () => nameProblem(a.name, context),
  () => (labelerOf(a, context) ? null : 'it names no labeler; pass --labeler NAME if one person labelled these'),
  () => (identifiable(a) ? null : 'it has no ID or no time with a zone'),
].reduce((found, check) => found ?? check(), null);

const labelOf = (a, context) => {
  const [, failureMode, rubricVersion] = NAME.exec(a.name);
  const { trace } = context.spans.get(a.span_id);
  const testCase = context.traces.get(trace).case;
  const id = `l-${createHash('sha256').update(`${a.id}|${a.updated_at}`).digest('hex').slice(0, 24)}`;
  const split = a.metadata?.split;
  return { id, trace, failureMode, ...(testCase ? { case: testCase } : {}), labeler: labelerOf(a, context),
    label: a.result?.label, note: noteOf(a), rubricVersion, ...(['train', 'dev', 'test'].includes(split) ? { split } : {}),
    at: timeOf(a.updated_at) };
};

const sameMoment = (l) => JSON.stringify([l.trace, l.failureMode, l.labeler, l.at]);
const saidBy = (l) => JSON.stringify([l.label, l.note, l.split ?? null]);
const byVersion = (a, b) => Number(older(b.label.rubricVersion, a.label.rubricVersion))
  - Number(older(a.label.rubricVersion, b.label.rubricVersion));

const contentProblem = (label) => {
  if (!['PASS', 'FAIL'].includes(label.label)) return 'its label is not PASS or FAIL';
  return typeof label.note === 'string' && label.note.trim() ? null : 'it has no note';
};

const entryOf = (a, context) => {
  const source = { annotation: String(a.name), span: String(a.span_id) };
  const problem = identityProblem(a, context);
  if (problem) return { ...source, reason: problem };
  const label = labelOf(a, context);
  return { ...source, label, version: context.rubrics.get(label.failureMode).version, reason: contentProblem(label) };
};

// Only attributable edits enter the timeline. A refused edit still has a time and an owner.
export const convertAnnotations = (annotations, context) => {
  const rows = annotations.map((a) => entryOf(a ?? {}, context));
  const valid = rows.filter((e) => !e.reason);
  const clash = new Set(valid.filter((e) => valid.some((o) => sameMoment(o.label) === sameMoment(e.label)
    && saidBy(o.label) !== saidBy(e.label))).map((e) => sameMoment(e.label)));
  const entries = rows.filter((e) => e.label).map((e) => ({ ...e, refused: Boolean(e.reason) || clash.has(sameMoment(e.label)) }));
  return { entries, rejected: [
    ...rows.filter((r) => r.reason).map(({ annotation, span, reason }) => ({ annotation, span, reason })),
    ...[...clash].map((key) => ({ annotation: key, reason: 'two different labels at the same time: label it again in Phoenix' })),
  ] };
};

const differs = (a, b) => saidBy(a) !== saidBy(b) || a.rubricVersion !== b.rubricVersion;

const withdrawal = ({ trace, failureMode, labeler, at }) => {
  const key = { trace, failureMode, labeler, at };
  const id = 'w-' + createHash('sha256').update(JSON.stringify(key)).digest('hex').slice(0, 24);
  return { id, ...key, withdrawn: true };
};

const refusal = ({ annotation, span }, olderExport) => ({ annotation, span,
  reason: (olderExport ? 'This export is older.' : 'The label changed within the same second.')
    + ' To change it, label it again in Phoenix at a later time and export again' });

// At equal times a refusal wins, then the highest rubric version. latest keeps this tie order.
const byPriority = (a, b) => Number(Boolean(a.refused)) - Number(Boolean(b.refused)) || byVersion(a, b);
const index = (lines) => new Map(latestLabels(lines).map((l) => [keyOf(l), l]));

const canWithdraw = (after, { label, version, refused }) => {
  const current = after.get(keyOf(label));
  if (!current || current.withdrawn || Date.parse(label.at) < Date.parse(current.at)) return false;
  return !refused || current.rubricVersion === version;
};

export const mergeLabels = (lines, entries) => {
  const counting = index(lines);
  const ordered = [...entries].sort(byPriority);
  const prior = (e) => counting.get(keyOf(e.label));
  const delta = (e) => Date.parse(e.label.at) - Date.parse(prior(e)?.at);
  const newest = latest(ordered.map((e) => ({ ...e, at: e.label.at })), (e) => keyOf(e.label));
  const conflicts = newest.filter((e) => !e.refused && (delta(e) < 0 || (delta(e) === 0 && differs(e.label, prior(e)))));
  const fresh = ordered.filter((e) => !e.refused && (!prior(e) || delta(e) > 0)).map((e) => e.label);
  // Include complete history from this export so an older edit cannot surface on reimport.
  const after = index([...lines, ...fresh]);
  const blocked = [...newest.filter((e) => e.refused), ...conflicts];
  const withdrawals = blocked.filter((e) => canWithdraw(after, e)).map((e) => withdrawal(e.label));
  return { added: [...fresh, ...withdrawals], rejected: conflicts.map((e) => refusal(e, delta(e) < 0)) };
};
