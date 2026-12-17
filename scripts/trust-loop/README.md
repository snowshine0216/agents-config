# Trust-loop tools

Run the portable offline suite with `node --test tests/trust-loop/*.test.mjs` from this checkout. Node's standard library is the only dependency. All test homes and project fixtures are disposable. No personal client settings or model endpoints are changed by the tests.

## Evidence and reviewer API

Declare expected criteria and check IDs from accepted project policy **before** collecting results. Pass these expectations separately from submitted evidence; never derive expected coverage from reviewer rows. Use full 40-character candidate commits.

```js
const request = {
  task: 'T1', runId: 'run-1', commit: 'a'.repeat(40),
  artifactRoot: './run-1',
  expectedChecks: ['domain.unit'],
  expectedCriteria: [{ id: 'C1', evidenceTypes: ['unit'], checkIds: ['domain.unit'] }],
  evidence: {
    task: 'T1', runId: 'run-1', commit: 'a'.repeat(40), clean: true, stage: 'full',
    checks: [{ id: 'domain.unit', type: 'unit', status: 'PASS',
      artifact: 'unit.log', sha256: '<SHA-256 of actual unit.log bytes>' }],
  },
};
```

`parseVerdict(text, request)` returns `verdict`, `ok` and a rejection reason. A valid response has this exact header and table shape; evidence cells contain comma-separated check IDs, not free prose, path strings or fuzzy criterion fragments:

```text
Verdict: PASS
Task: T1
Run: run-1
Commit: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Independent: yes

| Criterion | Result | Evidence |
|---|---|---|
| C1 | MET | domain.unit |
```

Results are MET, NOT MET or NOT PROVEN. Every criterion and expected check must appear exactly once. Every evidence kind and criterion-specific check must match. Files must exist under artifactRoot (including after symlink resolution) with matching hashes. Quick, dirty, stale and omitted evidence cannot pass. NOT MET yields FAIL; missing or inconclusive proof yields UNPROVEN.

`runReview({...request, adapterId, builderId, reviewerId, prompt, approvedAdapters})` invokes only the selected approved adapter. Distinct builder/reviewer identities are required. Caller controls the project checkout/working directory and prompt; include the original requirements, accepted criteria, candidate and run in the prompt. Codex uses ephemeral, read-only execution with user config disabled. Claude uses fresh nonpersistent plan mode, restricted read tools, no interactive permission fallback, no configured MCP servers and no user/project/local settings. Antigravity is unqualified and returns UNPROVEN. Adapter flags describe intended restrictions; the offline tests and CLI help inspection do not establish actual runtime behavior or protect against a malicious host configuration.

## CLI and control matrix

Offline validation:

```sh
node scripts/trust-loop/review-cli.mjs --request request.json --grade verdict.md
node scripts/trust-loop/review-cli.mjs --matrix matrix.json
```

The matrix is `{clients:["codex","claude","antigravity"], controls:[{id:"good",expected:"PASS",request:"good-request.json"}],records:[{client:"codex",control:"good",receipt:"codex-good.json"}]}`. Include good, broken, stale and missing-check controls with predetermined PASS/FAIL/UNPROVEN expectations and an expectedReason substring for each negative control. Every client/control pair needs its own actual client receipt in a distinct file; both request and receipt must include matching controlId. Missing, duplicate, unknown, unavailable and unqualified pairs remain UNPROVEN. Paths in requests/matrices resolve relative to their containing file. Grade paths supplied on CLI resolve from the working directory.

Only after separate project authorization and any necessary budget approval, `--request request.json --execute --authorized-live --output receipt.json` executes a client and writes a fresh receipt without overwriting a previous one. Request must include the runReview fields above. The flag records caller authorization; it does not grant authority or budget. No live review is part of the default suite.

Receipts and hashes validate recorded identities and coverage, **not provenance or truthful execution**. Receipts are unsigned local records. Independently inspect actual invocation/transcript provenance before treating a matrix as independent assessment. Do not relabel injected test outputs as live results.

## Completion stages

`buildCompletionReport({...request, expectedStages:{full:['domain.unit']}, stages:{full:{status:'PASS',evidence:request.evidence}}})` requires a manifest for each declared PASS stage. Each manifest must match that stage. Expected stages and check sets come from project policy. All declared required stages must pass; full is always needed for LOCAL_PASS. Quick/full/deep/replay/live/hosted/release remain separate. Preserve retries and missingProof. The summary is a consumer of project evidence, not an execution engine or release authorization.

## Static discovery, runtime probes and installation

`clients.mjs` reports static pointer configuration separately from `discovery.status`, which stays UNPROVEN. `discoveryRequest({clientId,homeDir,challenge})` generates a fresh file-hash challenge. Run its prompt in the selected authorized fresh client, retain the actual transcript, then call `validateDiscovery({request,output,homeDir,which})`. The response contains matching clientId/challenge, files [{path,sha256}], rules [plan-first,binary-scoring,independent-review,strictest-permission] and conflicts []. A valid recorded probe proves only that challenge; it does not certify all future client behavior. No runtime probe has been run by the offline tests.

Bootstrap detects canonical QA maps/ledgers/criteria before proposing new records; it never adds a parallel criteria registry when an existing QA system is detected. Ambiguous/custom paths require project adaptation rather than silently inventing authority. Check `records`, `created`, and `skipped` from a dry run.

Installer preflights all target paths, rejects symlinks/directories, backs up originals and modes, and atomically writes a prepared recovery manifest before editing targets. A unique backup directory is required. Each target replacement is atomic; a caught interruption restores originals. A killed process leaves the prepared manifest for `install.mjs --restore <backup>`. Restore is repeatable. This is process-interruption recovery, not a multi-file transaction for simultaneous readers or a power-loss durability guarantee. It preserves client-specific settings and never modifies settings files.
