// Canonical JSON and the plan digest, as defined in contracts.md. Shared by the scripts and the suite.
import { createHash } from 'node:crypto';

export const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
};

export const digestOf = (value) => createHash('sha256').update(canonical(value)).digest('hex');
