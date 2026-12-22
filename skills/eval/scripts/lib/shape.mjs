// Small checkers: each returns a list of { path, message } problems and never throws.
export const problem = (path, message) => [{ path, message }];
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const join = (path, key) => (path ? `${path}.${key}` : String(key));

const when = (test, message) => (v, path) => (test(v) ? [] : problem(path, message));
export const text = when((v) => typeof v === 'string' && v.trim() !== '', 'must be non-empty text');
export const ID = /^[a-z0-9][a-z0-9-]*$/;
export const id = when((v) => typeof v === 'string' && ID.test(v), 'must be an ID matching ^[a-z0-9][a-z0-9-]*$');
export const bool = when((v) => typeof v === 'boolean', 'must be true or false');
export const freeObject = when(isObject, 'must be an object');
export const integer = (min, max = Infinity) => when((v) => Number.isInteger(v) && v >= min && v <= max,
  `must be an integer, ${min} or more${max === Infinity ? '' : ` and at most ${max}`}`);
export const amount = when((v) => Number.isFinite(v) && v >= 0, 'must be a number, 0 or more');
export const currency = when((v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v), 'must be a three-letter uppercase currency code');
export const oneOf = (...values) => when((v) => values.includes(v), `must be one of ${values.join(', ')}`);
export const nullable = (spec) => (v, path) => (v === null ? [] : spec(v, path));

export const array = (item, { min = 0, unique = false } = {}) => (v, path) => {
  if (!Array.isArray(v)) return problem(path, 'must be an array');
  return [
    ...(v.length < min ? problem(path, `needs at least ${min}`) : []),
    ...(unique && new Set(v).size < v.length ? problem(path, 'must not repeat an item') : []),
    ...v.flatMap((x, i) => item(x, join(path, i))),
  ];
};

// fields: name -> spec (required) or [spec, isRequired(parent)].
export const object = (fields) => (v, path) => {
  if (!isObject(v)) return problem(path, 'must be an object');
  const unknown = Object.keys(v).filter((k) => !Object.hasOwn(fields, k));
  return [
    ...unknown.flatMap((k) => problem(join(path, k), 'unknown field')),
    ...Object.entries(fields).flatMap(([key, entry]) => {
      const [spec, required] = Array.isArray(entry) ? entry : [entry, () => true];
      if (Object.hasOwn(v, key)) return spec(v[key], join(path, key));
      return required(v) ? problem(join(path, key), 'is required') : [];
    }),
  ];
};
