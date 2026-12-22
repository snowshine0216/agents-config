#!/usr/bin/env node
// Create a new suite from an approved plan on stdin. Exit 0 created, 1 refused, 2 bad input.
import { options, projectDir, readStdin, run } from './lib/cli.mjs';
import { checkPlan } from './lib/plan.mjs';
import { writeNew } from './lib/safe-write.mjs';
import { suiteFiles } from './lib/suite-files.mjs';

const refused = (exit, problems) => ({ exit, body: { refused: problems, created: [] } });

await run((argv) => {
  const { project, digest } = options(argv, ['project', 'digest']);
  const root = projectDir(project);
  const checked = checkPlan(readStdin());
  if (checked.exit !== 0) return refused(checked.exit, checked.problems);
  if (checked.digest !== digest) {
    return refused(1, [{ path: '', message: `the plan digest is ${checked.digest}, not the approved --digest` }]);
  }
  const outcome = writeNew(root, suiteFiles(checked.plan, new Date().toISOString().slice(0, 10)));
  return { exit: outcome.refused.length ? 1 : 0, body: outcome };
});
