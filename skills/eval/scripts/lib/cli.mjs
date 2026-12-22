// Shared script shell: arguments, stdin, one JSON document on stdout, no stack traces.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';

export class InputError extends Error {}

export const options = (argv, names) => {
  const spec = Object.fromEntries(names.map((n) => [n, { type: 'string' }]));
  const values = (() => {
    try { return parseArgs({ args: argv, options: spec, strict: true }).values; } catch (e) { throw new InputError(e.message); }
  })();
  const missing = names.filter((n) => !values[n]);
  if (missing.length) throw new InputError(`missing --${missing.join(', --')}`);
  return values;
};

export const projectDir = (path) => {
  try {
    const real = realpathSync(path);
    if (statSync(real).isDirectory()) return real;
  } catch { /* reported below */ }
  throw new InputError('--project is not a folder');
};

export const readStdin = () => {
  try { return readFileSync(0, 'utf8'); } catch { return ''; }
};

// main returns { exit, body }.
export const run = async (main) => {
  const outcome = await (async () => {
    try { return await main(process.argv.slice(2)); } catch (e) {
      return { exit: 2, body: { problems: [{ path: '', message: String(e?.message ?? e) }] } };
    }
  })();
  process.stdout.write(`${JSON.stringify(outcome.body, null, 2)}\n`);
  process.exitCode = outcome.exit;
};
