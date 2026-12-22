#!/usr/bin/env node
// Print the judge prompt for one failure mode. Writes nothing and calls no model. Exit 0 filled, 1 refused, 2 bad input.
// Usage: node judge-prompt.mjs --project DIR --failure-mode ID [--trace ID]...
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadSuite } from '../templates/node/lib/load.mjs';
import { InputError, projectDir, run } from './lib/cli.mjs';
import { judgePrompt } from './lib/judge-prompt.mjs';

await run((argv) => {
  const spec = { project: { type: 'string' }, 'failure-mode': { type: 'string' }, trace: { type: 'string', multiple: true } };
  const { values } = parseArgs({ args: argv, options: spec, strict: true });
  if (!values.project || !values['failure-mode']) throw new InputError('usage: --project DIR --failure-mode ID [--trace ID]...');
  const evals = join(projectDir(values.project), 'evals');
  const body = judgePrompt(loadSuite(evals), evals, values['failure-mode'], values.trace ?? []);
  return { exit: body.refused ? 1 : 0, body };
});
