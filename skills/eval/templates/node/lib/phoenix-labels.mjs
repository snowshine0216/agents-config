// Turn exported annotations into labels. Only a person's PASS or FAIL on the root span of an imported
// trace becomes a label, named <failure-mode-id>-v<version>, for example wrong-join-v0.1.
// The annotation fields were checked against an export captured from Phoenix 23.2.0. Documented at:
//   https://arize.com/docs/phoenix/sdk-api-reference/rest-api/api-reference/annotations/get-span-annotations-for-a-list-of-span_ids
import { createHash } from 'node:crypto';
import { sanitize } from './content.mjs';
import { keyOf, latest, older } from './labels.mjs';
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
  const [, mode, version] = NAME.exec(name) ?? [];
  if (!mode) return 'the name has no rubric version: it must be <failure-mode-id>-v<MAJOR.MINOR>';
  if (!context.rubrics.has(mode)) return 'the name is for an unknown failure mode';
  return older(context.rubrics.get(mode).version, version) ? 'its rubric version is newer than the rubric file' : null;
};

const noteOf = (a) => sanitize({ note: a.result?.explanation }, { allow: ['note'], root: 'input', maxChars: 1000 }).content?.note;
const labelerOf = (a, context) => [a.user_id, a.metadata?.labeler, context.labeler].find((v) => typeof v === 'string' && v !== '');

const problemOf = (a, context) => [
  () => (a.annotator_kind === 'HUMAN' ? null : 'it is not a human label'),
  () => targetProblem(a, context),
  () => nameProblem(a.name, context),
  () => (['PASS', 'FAIL'].includes(a.result?.label) ? null : 'its label is not PASS or FAIL'),
  () => (noteOf(a)?.trim() ? null : 'it has no note'),
  () => (labelerOf(a, context) ? null : 'it names no labeler; pass --labeler NAME if one person labelled these'),
  () => (typeof a.id === 'string' && timeOf(a.updated_at) ? null : 'it has no ID or no time with a zone'),
].reduce((found, check) => found ?? check(), null);

const labelOf = (a, context) => {
  const [, failureMode, rubricVersion] = NAME.exec(a.name);
  const { trace } = context.spans.get(a.span_id);
  const testCase = context.traces.get(trace).case;
  const id = `l-${createHash('sha256').update(`${a.id}|${a.updated_at}`).digest('hex').slice(0, 24)}`;
  const split = a.metadata?.split;
  return { id, trace, failureMode, ...(testCase ? { case: testCase } : {}), labeler: labelerOf(a, context),
    label: a.result.label, note: noteOf(a), rubricVersion, ...(['train', 'dev', 'test'].includes(split) ? { split } : {}),
    at: timeOf(a.updated_at) };
};

const sameMoment = (l) => JSON.stringify([l.trace, l.failureMode, l.labeler, l.at]);
const saidBy = (l) => JSON.stringify([l.label, l.note, l.split ?? null]);
const byVersion = (a, b) => Number(older(b.label.rubricVersion, a.label.rubricVersion))
  - Number(older(a.label.rubricVersion, b.label.rubricVersion));

const entryOf = (a, context) => ({ label: labelOf(a, context), annotation: a.name, span: a.span_id });

// context: { spans: id -> { trace, isRoot }, traces: id -> { case }, rubrics: mode -> { version }, labeler }
export const convertAnnotations = (annotations, context) => {
  const rows = annotations.map((a) => ({ a: a ?? {}, reason: problemOf(a ?? {}, context) }));
  const entries = rows.filter((r) => !r.reason).map((r) => entryOf(r.a, context));
  // Two different labels at one moment: which one counts is not guessed.
  const clash = new Set(entries.filter((e) => entries.some((o) => sameMoment(o.label) === sameMoment(e.label)
    && saidBy(o.label) !== saidBy(e.label))).map((e) => sameMoment(e.label)));
  return { entries: entries.filter((e) => !clash.has(sameMoment(e.label))), rejected: [
    ...rows.filter((r) => r.reason).map((r) => ({ annotation: String(r.a.name), span: String(r.a.span_id), reason: r.reason })),
    ...[...clash].map((key) => ({ annotation: key, reason: 'two different labels at the same time: label it again in Phoenix' })),
  ] };
};

const differs = (a, b) => saidBy(a) !== saidBy(b) || a.rubricVersion !== b.rubricVersion;

const stale = (counting) => `it differs from the ${counting.label} label that counts, which is as new or newer: this export is older, `
  + 'or the label changed within the same second. To change it, label it again in Phoenix at a later time and export again';

// lines: labels.jsonl. A line is added only when it is newer than the one that counts for that person and
// trace. The export's newest annotation must then agree with what counts, or it is rejected.
export const mergeLabels = (lines, entries) => {
  const counting = new Map(latest(lines, keyOf).map((l) => [keyOf(l), l]));
  const newer = ({ label }) => !(Date.parse(label.at) <= Date.parse(counting.get(keyOf(label))?.at));
  const ordered = [...entries].sort(byVersion);
  const newest = latest(ordered.map((e) => ({ ...e, at: e.label.at })), (e) => keyOf(e.label));
  const refused = newest.filter((e) => !newer(e) && differs(e.label, counting.get(keyOf(e.label))));
  return { added: ordered.filter(newer).map((e) => e.label), rejected: refused.map((e) => ({
    annotation: e.annotation, span: e.span, reason: stale(counting.get(keyOf(e.label))) })) };
};
