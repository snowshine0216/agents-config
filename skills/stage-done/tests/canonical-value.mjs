import { createHash } from 'node:crypto'

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const stable = value => Array.isArray(value) ? value.map(stable) : isObject(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value
export const canonicalValueDigest = value => createHash('sha256').update(JSON.stringify(stable(value)) ?? 'undefined').digest('hex')
