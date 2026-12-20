// node:test reporter: one JSON line per finished leaf test, consumed by node-check.mjs.
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

const SETUP_CODES = new Set([
  'ERR_MODULE_NOT_FOUND',
  'ERR_INVALID_MODULE_SPECIFIER',
  'ERR_UNSUPPORTED_ESM_URL_SCHEME',
  'ERR_UNSUPPORTED_DIR_IMPORT',
  'ERR_PACKAGE_PATH_NOT_EXPORTED',
  'ENOENT',
]);
const SETUP_RE = /\b(SyntaxError|ERR_MODULE_NOT_FOUND|ERR_INVALID_MODULE_SPECIFIER|ERR_UNSUPPORTED_ESM_URL_SCHEME|ERR_UNSUPPORTED_DIR_IMPORT|ERR_PACKAGE_PATH_NOT_EXPORTED|ENOENT)\b/;

const fileKey = (p) => { if (!p) return ''; try { return realpathSync(p); } catch { return resolve(p); } };
const isSetupError = (err) => Boolean(err && (err.name === 'SyntaxError' || SETUP_CODES.has(err.code)));

const failureInfo = (data, stderr) => {
  const err = data.details?.error;
  const cause = err?.cause;
  const fileLevel = Boolean(data.file && fileKey(data.name) === fileKey(data.file) && err?.message === 'test failed');
  const stderrSetup = fileLevel && SETUP_RE.test(stderr);
  const setup = data.details?.type === 'hook' || err?.failureType === 'hookFailed'
    || isSetupError(err) || isSetupError(cause) || stderrSetup;
  const stderrLine = stderrSetup ? stderr.split('\n').find((l) => SETUP_RE.test(l))?.trim() : null;
  const message = String(stderrLine ?? cause?.message ?? err?.message ?? 'failed');
  return { kind: setup ? 'setup' : 'assertion', message };
};

const row = (type, data, stderrByFile) => ({
  name: data.name,
  file: data.file ?? null,
  ok: type === 'test:pass',
  skipped: Boolean(data.skip || data.todo),
  ...(type === 'test:fail' ? { failure: failureInfo(data, stderrByFile.get(fileKey(data.file)) ?? '') } : {}),
});

export default async function* checkReporter(source) {
  const stderrByFile = new Map();
  for await (const { type, data } of source) {
    if (type === 'test:stderr' && data.file) {
      const k = fileKey(data.file);
      const prev = stderrByFile.get(k) ?? '';
      if (prev.length < 4096) stderrByFile.set(k, `${prev}${data.message}`);
    } else if ((type === 'test:pass' || type === 'test:fail') && data.details?.type !== 'suite') {
      yield `${JSON.stringify(row(type, data, stderrByFile))}\n`;
    }
  }
}
