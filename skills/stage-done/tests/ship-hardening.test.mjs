import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (relative) => readFileSync(path.join(repoRoot, relative), 'utf8');
const ship = (relative) => read(`skills/ship/${relative}`);

test('staged Ship derives every route identity from an arbitrary active packet', () => {
  const fixture = JSON.parse(read('skills/stage-done/tests/fixtures/non-stage1-packet.json'));
  const core = fixture.packetCore;
  assert.deepEqual({
    STAGE_BRANCH: core.stageBranch,
    INTEGRATION_TARGET: core.integrationTarget,
    CANDIDATE_SHA: core.candidateSha,
    FROZEN_INTEGRATION_SHA: core.frozenIntegrationSha,
    GATE_ARGV: core.gateHook.argv,
    GATE_CWD: core.gateHook.cwd,
    PR_HEAD: core.pr.head,
    PR_BASE: core.pr.base,
  }, {
    STAGE_BRANCH: 'feature/mars-orbit-s8',
    INTEGRATION_TARGET: 'integration/mars-orbit',
    CANDIDATE_SHA: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    FROZEN_INTEGRATION_SHA: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    GATE_ARGV: ['python', 'tools/run_gate.py', '--packet', 'plans/mars-orbit/packet-v9.json'],
    GATE_CWD: '/workspace/mars-orbit',
    PR_HEAD: 'feature/mars-orbit-s8',
    PR_BASE: 'integration/mars-orbit',
  });

  const detect = ship('workflow/00-detect-platform.md');
  for (const name of [
    'STAGE_BRANCH', 'INTEGRATION_TARGET', 'CANDIDATE_SHA', 'FROZEN_INTEGRATION_SHA',
    'GATE_ARGV', 'GATE_CWD', 'PR_HEAD', 'PR_BASE',
  ]) assert.match(detect, new RegExp(`\\b${name}\\b`));

  const routes = {
    merge: ship('workflow/03-merge-base.md'),
    gate: ship('workflow/07-plan-completion.md'),
    commit: ship('workflow/13-commit.md'),
    push: ship('workflow/14-push.md'),
    pr: ship('workflow/15-create-pr.md'),
  };
  const assertCommandRouting = (sources) => {
    assert.match(sources.merge, /git fetch origin "\$INTEGRATION_TARGET"/);
    assert.match(sources.merge, /git merge "origin\/\$INTEGRATION_TARGET" --no-edit/);
    assert.match(sources.merge, /FROZEN_INTEGRATION_SHA[\s\S]*ancestor[\s\S]*CANDIDATE_SHA/);
    assert.match(sources.gate, /from `GATE_CWD`[\s\S]*`GATE_ARGV` array directly/);
    assert.match(sources.commit, /codeRevision` equal to[\s\S]*`CANDIDATE_SHA`/);
    assert.match(sources.push, /push origin "\$CANDIDATE_SHA:refs\/heads\/\$STAGE_BRANCH"/);
    assert.match(sources.pr, /gh pr create --base "\$INTEGRATION_TARGET" --head "\$STAGE_BRANCH"/);
    assert.match(sources.pr, /glab mr create --target-branch "\$INTEGRATION_TARGET" --source-branch "\$STAGE_BRANCH"/);
    assert.match(sources.pr, /PR_HEAD[\s\S]*STAGE_BRANCH[\s\S]*PR_BASE[\s\S]*INTEGRATION_TARGET/);
  };
  assertCommandRouting(routes);
  for (const [route, from, to] of [
    ['merge', 'git fetch origin "$INTEGRATION_TARGET"', 'git fetch origin "wrong/ref"'],
    ['merge', 'FROZEN_INTEGRATION_SHA', 'WRONG_FROZEN_SHA'],
    ['gate', 'from `GATE_CWD`', 'from `/wrong/cwd`'],
    ['commit', '`CANDIDATE_SHA`', '`WRONG_CANDIDATE_SHA`'],
    ['push', '$CANDIDATE_SHA:refs/heads/$STAGE_BRANCH', 'bad:refs/heads/wrong'],
    ['pr', '--base "$INTEGRATION_TARGET" --head "$STAGE_BRANCH"', '--base "wrong" --head "wrong"'],
  ]) {
    assert.throws(
      () => assertCommandRouting({ ...routes, [route]: routes[route].replaceAll(from, to) }),
      `${route} accepted wrong routing value`,
    );
  }

  const reusableRules = [
    ship('SKILL.md'),
    ...['00-detect-platform.md', '01-preflight.md', '03-merge-base.md', '04-test-bootstrap.md',
      '05-run-tests.md', '06-coverage-audit.md', '07-plan-completion.md', '08-pre-landing-review.md',
      '09-adversarial-review.md', '10-version-bump.md', '11-changelog.md', '12-todos.md',
      '13-commit.md', '14-push.md', '15-create-pr.md'].map((name) => ship(`workflow/${name}`)),
  ].join('\n');
  assert.doesNotMatch(reusableRules, /codex\/desk-completion-s1|1b182a2d52c718518b6e066709a050cdcbc03b5d|2026-09-21-tushare-csi800-complete-facts|stage-packet-v[67]\.json/);
});

test('writer lease fails closed before every staged mutation boundary', () => {
  const leaseReference = ship('references/writer-lease.md');
  for (const pattern of [
    /git-common-dir[\s\S]*qa-writer-lease/,
    /owner[\s\S]*task[\s\S]*checkout[\s\S]*unique `token`[\s\S]*active-task/i,
    /repository-state SHA-256/i,
    /existing[\s\S]*incomplete[\s\S]*mismatch[\s\S]*block/i,
    /release[\s\S]*exact token/i,
  ]) assert.match(leaseReference, pattern);
  assert.match(leaseReference, /borrowed[\s\S]*does not[\s\S]*release/i);
  const entry = ship('workflow/00-detect-platform.md');
  assert.ok(entry.indexOf('writer-lease protocol') < entry.indexOf('git remote get-url origin'));
  assert.match(ship('workflow/15-create-pr.md'), /borrowed[\s\S]*return the retained lease unchanged/i);

  const boundaries = [
    ['workflow/03-merge-base.md', 'guard --boundary merge', 'git merge "origin/$INTEGRATION_TARGET" --no-edit'],
    ['workflow/02-distribution-check.md', 'guard --boundary commit', 'write the workflow file'],
    ['workflow/02-distribution-check.md', 'guard --boundary commit', 'append one owned TODO entry'],
    ['workflow/04-test-bootstrap.md', 'guard --boundary commit', 'git commit -m "chore: bootstrap test framework"'],
    ['workflow/06-coverage-audit.md', 'guard --boundary commit', 'then commit separately'],
    ['workflow/13-commit.md', 'guard --boundary commit', 'git add -- <owned-path-1>'],
    ['workflow/14-push.md', 'guard --boundary push', 'git -c push.followTags=false push'],
    ['workflow/15-create-pr.md', 'guard --boundary pr', 'gh pr create'],
    ['references/failure-triage.md', 'guard --boundary switch', 'add or remove that worktree'],
    ['../stage-done/references/merge.md', 'guard --boundary merge', 'Merge the exact open stage PR once'],
    ['../stage-done/references/merge.md', 'guard --boundary switch', 'Switch the same checkout'],
    ['../stage-done/references/merge.md', 'guard --boundary post-switch', 'verify that exact SHA'],
    ['../stage-done/references/handoff-refresh.md', 'guard --boundary commit', 'Stage only those exact two paths'],
    ['../stage-done/references/handoff-refresh.md', 'guard --boundary push', 'push, and re-read them'],
    ['../stage-done/references/next-prompt.md', 'guard --boundary pr', 'open the final integration-to-base PR'],
  ];
  for (const [relative, guard, mutation] of boundaries) {
    const source = ship(relative);
    const guardAt = source.indexOf(guard);
    const mutationAt = source.indexOf(mutation);
    assert.ok(guardAt >= 0 && mutationAt > guardAt, `${relative}: ${guard} must precede ${mutation}`);
  }

  const checkout = mkdtempSync(path.join(os.tmpdir(), 'writer-lease-test-'));
  const otherCheckout = mkdtempSync(path.join(os.tmpdir(), 'writer-lease-other-'));
  const script = path.join(repoRoot, 'skills/ship/scripts/writer_lease.py');
  const run = (args) => spawnSync('python3', [script, ...args], { encoding: 'utf8' });
  const git = (args) => spawnSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });
  const statusDigest = () => {
    const result = run(['status', '--checkout', checkout]);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).statusSha256;
  };
  try {
    assert.equal(git(['init', '-q']).status, 0);
    assert.equal(spawnSync('git', ['-C', otherCheckout, 'init', '-q']).status, 0);
    writeFileSync(path.join(checkout, 'tracked.txt'), 'clean\n');
    assert.equal(git(['add', 'tracked.txt']).status, 0);
    assert.equal(git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'init']).status, 0);

    const acquired = run(['acquire', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a', '--active-task', 'stage-a']);
    assert.equal(acquired.status, 0, acquired.stderr);
    const lease = JSON.parse(acquired.stdout);
    assert.equal(lease.leaseRole, 'owner');
    for (const [name, value] of [['owner', 'owner-a'], ['task', 'task-a'], ['checkout', lease.checkout]]) {
      assert.equal(readFileSync(path.join(checkout, '.git/qa-writer-lease', name), 'utf8').trim(), value);
    }
    const expectedStatus = statusDigest();
    const baseArgs = ['guard', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a',
      '--active-task', 'stage-a', '--token', lease.token, '--expected-status-sha256', expectedStatus,
      '--boundary', 'commit'];

    for (const boundary of ['commit', 'push', 'pr', 'merge', 'switch', 'post-switch']) {
      const matching = baseArgs.map((value, index) => baseArgs[index - 1] === '--boundary' ? boundary : value);
      assert.equal(run(matching).status, 0, boundary);
      const rejected = [
        matching.map((value) => value === lease.token ? 'foreign-token' : value),
        matching.map((value) => value === 'owner-a' ? 'owner-b' : value),
        matching.map((value) => value === 'task-a' ? 'task-b' : value),
        matching.map((value) => value === 'stage-a' ? 'stage-b' : value),
        matching.map((value) => value === checkout ? otherCheckout : value),
      ];
      rejected.forEach((changed, index) => {
        const sentinel = path.join(checkout, `mutated-${boundary}-${index}`);
        if (run(changed).status === 0) writeFileSync(sentinel, 'mutated\n');
        assert.equal(existsSync(sentinel), false, `${boundary}:${index}`);
      });
    }
    const nestedBorrower = baseArgs.map((value, index) => baseArgs[index - 1] === '--boundary' ? 'pr' : value);
    assert.equal(run(nestedBorrower).status, 0);
    assert.equal(existsSync(path.join(checkout, '.git/qa-writer-lease/token')), true);

    writeFileSync(path.join(checkout, 'tracked.txt'), 'drift-one\n');
    const modifiedOnce = statusDigest();
    writeFileSync(path.join(checkout, 'tracked.txt'), 'drift-two\n');
    assert.notEqual(statusDigest(), modifiedOnce);
    for (const boundary of ['commit', 'push', 'pr', 'merge', 'switch', 'post-switch']) {
      const drifted = baseArgs.map((value, index) => {
        if (value === expectedStatus) return modifiedOnce;
        return baseArgs[index - 1] === '--boundary' ? boundary : value;
      });
      const sentinel = path.join(checkout, `status-drift-${boundary}`);
      if (run(drifted).status === 0) writeFileSync(sentinel, 'mutated\n');
      assert.equal(existsSync(sentinel), false, `status:${boundary}`);
    }

    writeFileSync(path.join(checkout, 'untracked.txt'), 'one\n');
    const untrackedOnce = statusDigest();
    writeFileSync(path.join(checkout, 'untracked.txt'), 'two\n');
    assert.notEqual(statusDigest(), untrackedOnce);

    const badRelease = ['release', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a',
      '--active-task', 'stage-a', '--token', 'wrong'];
    assert.notEqual(run(badRelease).status, 0);
    const released = run(badRelease.map((value) => value === 'wrong' ? lease.token : value));
    assert.equal(released.status, 0, released.stderr);

    const leaseDirectory = path.join(checkout, '.git/qa-writer-lease');
    assert.notEqual(run(['acquire', '--checkout', checkout, '--owner', '', '--task', 'task-a', '--active-task', 'stage-a']).status, 0);
    assert.equal(existsSync(leaseDirectory), false);

    mkdirSync(leaseDirectory);
    for (const [name, value] of [['owner', 'owner-a'], ['task', 'task-a'], ['checkout', lease.checkout]]) {
      writeFileSync(path.join(leaseDirectory, name), `${value}\n`);
    }
    const upgraded = run(['acquire', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a', '--active-task', 'stage-a']);
    assert.equal(upgraded.status, 0, upgraded.stderr);
    const upgradedLease = JSON.parse(upgraded.stdout);
    assert.equal(upgradedLease.leaseRole, 'upgrader');
    const returned = run(['release', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a',
      '--active-task', 'stage-a', '--token', upgradedLease.token]);
    assert.equal(returned.status, 0, returned.stderr);
    assert.equal(JSON.parse(returned.stdout).status, 'returned');
    assert.deepEqual(new Set(['owner', 'task', 'checkout']), new Set(readdirSync(leaseDirectory)));
    rmSync(leaseDirectory, { recursive: true, force: true });

    mkdirSync(leaseDirectory);
    writeFileSync(path.join(leaseDirectory, 'owner'), 'owner-a\n');
    assert.notEqual(run(['acquire', '--checkout', checkout, '--owner', 'owner-a', '--task', 'task-a', '--active-task', 'stage-a']).status, 0);
    assert.notEqual(run(baseArgs).status, 0);
  } finally {
    rmSync(checkout, { recursive: true, force: true });
    rmSync(otherCheckout, { recursive: true, force: true });
  }
});

test('Ship uses canonical branch names across every workflow step', () => {
  const files = [
    ...['00-detect-platform.md', '01-preflight.md', '02-distribution-check.md', '03-merge-base.md',
      '04-test-bootstrap.md', '05-run-tests.md', '06-coverage-audit.md', '07-plan-completion.md',
      '08-pre-landing-review.md', '09-adversarial-review.md', '10-version-bump.md',
      '11-changelog.md', '12-todos.md', '13-commit.md', '14-push.md', '15-create-pr.md']
      .map((name) => [`workflow/${name}`, ship(`workflow/${name}`)]),
    ...['failure-triage.md', 'pr-body-template.md', 'regression-rule.md',
      'test-framework-detection.md', 'version-bump-rules.md']
      .map((name) => [`references/${name}`, ship(`references/${name}`)]),
  ];
  for (const [name, source] of files) {
    assert.doesNotMatch(source, /<base>|<target>/, `${name} must not use undefined branch placeholders`);
  }
  const all = files.map(([, source]) => source).join('\n');
  assert.match(ship('workflow/00-detect-platform.md'), /STAGE_BRANCH[\s\S]*INTEGRATION_TARGET/);
  assert.match(all, /origin\/\$INTEGRATION_TARGET/);
  assert.match(ship('workflow/15-create-pr.md'), /PR_HEAD[\s\S]*STAGE_BRANCH[\s\S]*PR_BASE[\s\S]*INTEGRATION_TARGET/);
});

test('staged failures always block while ordinary pre-existing failures retain their waiver', () => {
  const runTests = ship('workflow/05-run-tests.md');
  const triage = ship('references/failure-triage.md');
  const regression = ship('references/regression-rule.md');
  assert.match(runTests, /staged failure policy[\s\S]*every failed named test[\s\S]*blocks/i);
  assert.match(runTests, /baseline comparison[\s\S]*diagnostic[\s\S]*never a waiver/i);
  assert.match(runTests, /ordinary non-stage failure policy[\s\S]*pre-existing[\s\S]*does not block/i);
  assert.match(triage, /ordinary non-stage only/i);
  assert.match(triage, /pre-existing \(non-blocking, noted\)/i);
  assert.doesNotMatch(
    [runTests, triage, regression, ship('workflow/14-push.md')].join('\n'),
    /git stash|git checkout|git pull\s+--rebase|git rebase/,
  );
  assert.match(regression, /guard --boundary switch[\s\S]*temporary[\s\S]*baseline worktree/i);
  assert.doesNotMatch(runTests.slice(runTests.search(/staged failure policy/i), runTests.search(/ordinary non-stage failure policy/i)), /continue[\s\S]*no in-branch/i);
});

test('GitHub and GitLab create and update PR bodies only from verified files', () => {
  const createPr = ship('workflow/15-create-pr.md');
  for (const pattern of [
    /test -f "\$PR_BODY_FILE"[\s\S]*test -s "\$PR_BODY_FILE"/,
    /gh pr create[\s\S]*--body-file "\$PR_BODY_FILE"/,
    /gh pr edit[\s\S]*--body-file "\$PR_BODY_FILE"/,
    /test -f "\$MR_DESCRIPTION_FILE"[\s\S]*test -s "\$MR_DESCRIPTION_FILE"/,
    /glab mr create[\s\S]*--description-file "\$MR_DESCRIPTION_FILE"/,
    /glab mr update[\s\S]*--description-file "\$MR_DESCRIPTION_FILE"/,
    /cleanup[\s\S]*explicit temporary/i,
  ]) assert.match(createPr, pattern);
  assert.doesNotMatch(createPr, /--body\s+"\$\(|--description\s+"\$\(|--body\s+"[^$]|--description\s+"[^$]/);
});
