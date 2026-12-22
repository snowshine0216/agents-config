// Current and stale human labels. A labeler's latest line for a trace and failure mode is the one that counts.
export const keyOf = (l) => JSON.stringify([l.trace, l.failureMode, l.labeler]);

// Sorted by time, so later entries replace earlier ones; equal times keep file order.
export const latest = (lines, key) => [...new Map([...lines].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  .map((line) => [key(line), line])).values()];

// A tie cannot undo a withdrawal. Otherwise preserve file order.
export const latestLabels = (lines) => latest([...lines].sort((a, b) =>
  Number(Boolean(a.withdrawn)) - Number(Boolean(b.withdrawn))), keyOf);

export const older = (a, b) => {
  const [major, minor] = a.split('.').map(Number);
  const [major2, minor2] = b.split('.').map(Number);
  return major < major2 || (major === major2 && minor < minor2);
};

export const staleLabels = (labels, rubrics) => latestLabels(labels).filter((l) => {
  const version = rubrics.get(l.failureMode)?.version;
  return !l.withdrawn && Boolean(version) && older(l.rubricVersion, version);
});

const agreed = (values) => (new Set(values).size === 1 ? values[0] : null);

// Resolve withdrawals before filtering by version. No other labeler can settle this key.
const state = (labels, mode) => {
  const rows = latestLabels(labels.filter((l) => l.failureMode === mode));
  const pending = new Set(rows.filter((l) => l.withdrawn).map((l) => l.trace));
  return { rows, pending };
};

const active = (labels, mode, version) => {
  const { rows, pending } = state(labels, mode);
  return rows.filter((l) => !pending.has(l.trace) && l.rubricVersion === version);
};

export const withdrawn = (labels, mode, trace) => state(labels, mode).pending.has(trace);

// labeler -> (trace -> label), from each labeler's current labels.
export const byLabeler = (labels, failureMode, version) => active(labels, failureMode, version)
  .reduce((map, l) => map.set(l.labeler, new Map([...(map.get(l.labeler) ?? []), [l.trace, l.label]])), new Map());

// trace -> { label, split } from current labels; null where labelers differ.
export const currentLabels = (labels, failureMode, version) => {
  const current = active(labels, failureMode, version);
  const grouped = current.reduce((map, l) => map.set(l.trace, [...(map.get(l.trace) ?? []), l]), new Map());
  return new Map([...grouped].map(([trace, own]) =>
    [trace, { label: agreed(own.map((l) => l.label)), split: agreed(own.map((l) => l.split ?? null)) }]));
};

export const labelCounts = (current) => {
  const count = (label) => [...current.values()].filter((v) => v.label === label).length;
  return { pass: count('PASS'), fail: count('FAIL') };
};

export const isBlocked = ({ pass, fail }) => pass < 20 || fail < 20;
