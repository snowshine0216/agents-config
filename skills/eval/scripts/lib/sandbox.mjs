// Start project code with a small environment, so it does not pick up API keys by accident.
import { spawnSync } from 'node:child_process';

const KEPT = ['PATH', 'HOME', 'TMPDIR'];

export const runNode = (args, { cwd, input = '' }) => spawnSync(process.execPath, args, {
  cwd, input, encoding: 'utf8', timeout: 30000, maxBuffer: 10_000_000, stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
  env: Object.fromEntries(KEPT.filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
});
