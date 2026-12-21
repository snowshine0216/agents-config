// Git repository scaffolding helpers for the disposable Python orders pilot fixture.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CORPUS_FILES, DECODE_VARIANTS, DEFAULT_LAYOUT, RETRY_POLICY_PY, SUBMIT_VARIANTS } from './python-orders-app.mjs';
import { adapterForPythonOrders, checkPy, gatePy, mutatePy, renderMakefile } from './python-orders-scripts.mjs';
import { testFuzzPy, testPropertiesPy, testSubmitPy } from './python-orders-checks.mjs';
import { render } from './python-orders-render.mjs';
import { runnerFiles } from './python-orders-runner.mjs';
import { runCheckPy, testModelPy, testReplayPy } from './python-orders-extra-checks.mjs';

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export const commitRepo = (repo, message) => {
  git(repo, 'add', '-A');
  git(repo, '-c', 'user.name=Pilot', '-c', 'user.email=pilot@example.invalid', 'commit', '-q', '--allow-empty', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
};

export const writeRepoFiles = (repo, files) => {
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) { rmSync(join(repo, rel), { force: true }); continue; }
    mkdirSync(dirname(join(repo, rel)), { recursive: true });
    writeFileSync(join(repo, rel), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
};

export const readRepoJson = (repo, rel) => JSON.parse(readFileSync(join(repo, rel), 'utf8'));

const appFiles = (layout, { decode, submit }) => ({
  '.gitignore': '__pycache__/\n*.pyc\n',
  'pyproject.toml': `[project]\nname = "${layout.pkg}-pilot"\n`,
  'Makefile': renderMakefile(layout),
  [`${layout.pkg}/__init__.py`]: '',
  [layout.decodePath]: decode,
  [layout.submitPath]: submit,
  [layout.retryPolicyPath]: RETRY_POLICY_PY,
});

const scriptFiles = (layout) => ({
  'scripts/check.py': checkPy(layout),
  'scripts/gate.py': gatePy(),
  'scripts/mutate.py': mutatePy(layout),
  'scripts/run_check.py': runCheckPy(),
});

const testFiles = (layout) => ({
  'tests/__init__.py': render('tests_init.py'),
  'tests/test_submit.py': testSubmitPy(layout),
  'tests/test_properties.py': testPropertiesPy(layout),
  'tests/test_fuzz.py': testFuzzPy(layout),
  'tests/test_model.py': testModelPy(layout),
  'tests/test_replay.py': testReplayPy(layout),
});

export const createPythonOrdersRepo = (repo, options = {}) => {
  const { layout = DEFAULT_LAYOUT, decode = DECODE_VARIANTS.ok, submit = SUBMIT_VARIANTS.ok, withPropertyFuzz = true, reviewedSubmit = submit } = options;
  mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  writeRepoFiles(repo, {
    ...appFiles(layout, { decode, submit }), ...scriptFiles(layout), ...testFiles(layout), ...CORPUS_FILES, ...runnerFiles(),
    '.trust-loop/adapter.json': adapterForPythonOrders(layout, { withPropertyFuzz, reviewedSubmit }),
  });
  return { layout, base: commitRepo(repo, 'base') };
};
