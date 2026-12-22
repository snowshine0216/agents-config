#!/usr/bin/env node
// Prove the suite can fail. Exit 0 PASS, 1 FAIL, 2 UNPROVEN or bad input.
import { options, projectDir, run } from './lib/cli.mjs';
import { checkSuite } from './lib/suite-check.mjs';

const EXIT = { PASS: 0, FAIL: 1, UNPROVEN: 2 };

const verdictOf = (checks) => {
  if (checks.some((c) => c.status === 'failed')) return 'FAIL';
  return checks.every((c) => c.status === 'proven') ? 'PASS' : 'UNPROVEN';
};

await run((argv) => {
  const root = projectDir(options(argv, ['project']).project);
  const checks = checkSuite(root);
  const verdict = verdictOf(checks);
  const open = checks.filter((c) => c.status !== 'proven').map((c) => `- ${c.name}: ${c.status}. ${c.detail}`);
  return { exit: EXIT[verdict], body: { verdict, checks, summary: [`${verdict}: ${checks.length} checks`, ...open].join('\n') } };
});
