// Renders the Python sources of the disposable orders pilot from python-orders-templates/*.tpl (@@name@@ tokens).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), 'python-orders-templates');
const moduleImport = (path) => path.replace(/\.py$/, '').replace(/\//g, '.');

export const layoutVars = (layout) => ({
  pkg: layout.pkg, decodePath: layout.decodePath, submitPath: layout.submitPath,
  decodeModule: moduleImport(layout.decodePath), submitModule: moduleImport(layout.submitPath),
});

export const render = (name, vars = {}) => readFileSync(join(TEMPLATES, `${name}.tpl`), 'utf8').replace(/@@(\w+)@@/g, (_, key) => {
  if (!(key in vars)) throw new Error(`template ${name} needs variable ${key}`);
  return vars[key];
});
