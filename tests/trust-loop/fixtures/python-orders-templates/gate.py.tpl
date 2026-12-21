import os, subprocess, sys, tempfile, time
# Blocking gate: run then verify through the pinned runner copy; verify's exit code is the gate's (0 proved, 1 FAIL, 2 UNPROVEN).
RUNNER = 'tools/trust-loop/trust-loop.mjs'

def resolve(rev):
    proc = subprocess.run(['git', 'rev-parse', '--verify', '--quiet', rev + '^{commit}'], capture_output=True, text=True)
    return proc.stdout.strip() if proc.returncode == 0 else None

def reviewed_base():
    base = os.environ.get('BASE', '').strip()
    if not base: sys.exit('gate: BASE is required, the reviewed base revision (for example: make gate BASE=origin/main)')
    if resolve(base) is None: sys.exit(f'gate: cannot resolve BASE {base}')
    if resolve(base) == resolve('HEAD'): sys.exit(f'gate: BASE {base} resolves to HEAD, so the comparison is empty; pass the reviewed base revision')
    return base

def main():
    out = os.environ.get('OUT') or tempfile.mkdtemp(prefix='orders-gate-')
    run_id = os.environ.get('RUN_ID') or f'gate-{int(time.time())}'
    args = ['--repo', '.', '--base', reviewed_base(), '--task', os.environ.get('TASK', 'orders-gate'), '--run-id', run_id, '--out', out]
    subprocess.call(['node', RUNNER, 'run', *args])
    return subprocess.call(['node', RUNNER, 'verify', *args])

if __name__ == '__main__':
    raise SystemExit(main())
