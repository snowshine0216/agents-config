#!/usr/bin/env node
// Check a plan read from stdin. Writes nothing. Exit 0 valid, 1 breaks a rule, 2 not readable.
import { readStdin, run } from './lib/cli.mjs';
import { checkPlan } from './lib/plan.mjs';

await run(() => {
  const { exit, problems, digest, blockedJudges, summary } = checkPlan(readStdin());
  return { exit, body: { valid: exit === 0, problems, digest, blockedJudges, summary } };
});
