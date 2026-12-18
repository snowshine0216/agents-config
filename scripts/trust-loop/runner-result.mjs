// Runner-produced evidence, never inferred from a successful process exit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateArtifactResult } from './artifact-result.mjs';

export const readRunnerResult = ({ resultDir, identity, id, type }) => {
  const bytes = readFileSync(join(resultDir, `${identity.stage}-${id}.json`));
  const result = JSON.parse(bytes);
  if (result.schema !== 'trust-loop/check-v1') throw Error('runner must emit typed check-v1 evidence');
  validateArtifactResult(bytes, { id, type, status: 'PASS' }, identity);
  if (result.skipped === true) throw Error('skipped check cannot pass');
  if (result.assertions.some(row => row.skipped !== false)) throw Error('runner assertions must explicitly be unskipped');
  return { bytes, result };
};
