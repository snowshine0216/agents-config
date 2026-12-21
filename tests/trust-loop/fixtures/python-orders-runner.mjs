// Pinned copy of the shared runner installed into the disposable repo so its native gate runs offline.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = join(dirname(fileURLToPath(import.meta.url)), '../../../scripts/trust-loop');
export const RUNNER_DIR = 'tools/trust-loop';
const RUNNER_FILES = ['adapter', 'obligations', 'rules', 'correct-check', 'evidence', 'artifact-result', 'git-io', 'results', 'trust-loop'].map((n) => `${n}.mjs`);

export const runnerFiles = () => Object.fromEntries(RUNNER_FILES.map((f) => [`${RUNNER_DIR}/${f}`, readFileSync(join(SOURCE, f), 'utf8')]));
