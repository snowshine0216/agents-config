import ast, pathlib, sys
ROOT = pathlib.Path('.').resolve()
ALLOWED = '@@submitPath@@'
bad = []
for path in sorted(ROOT.rglob('*.py')):
    rel = path.relative_to(ROOT).as_posix()
    if rel.startswith('tests/') or rel.startswith('scripts/') or rel == ALLOWED:
        continue
    tree = ast.parse(path.read_text('utf-8'), filename=rel)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import) and any(a.name == 'sqlite3' for a in node.names):
            bad.append(f'{rel}: forbidden import sqlite3')
        if isinstance(node, ast.ImportFrom) and node.module == 'sqlite3':
            bad.append(f'{rel}: forbidden from sqlite3 import')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
print('static AST check ok')
