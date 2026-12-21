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

Artifact bytes must also parse as a passing result of the declared kind. Preferred JSON format (the identity fields must match the manifest and check exactly):

```json
{
  "schema": "trust-loop/check-v1",
  "task": "T1", "runId": "run-1", "commit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "stage": "full", "id": "domain.unit", "type": "unit", "status": "PASS",
  "assertions": [{ "name": "addition persists", "ok": true }]
}
```

Assertions must be nonempty, uniquely named and all `ok: true`. Supported kinds are unit, journey, browser, static, mutation, property, fuzz, model, replay, live, hosted, release, integration, typecheck and lint. Unknown kinds and arbitrary success prose are UNPROVEN. Producers for other tools must emit the envelope above; generic log text is deliberately not interpreted as success.

For compatibility with retained pilot evidence, `unit` also accepts verbose Python unittest logs with a positive executed count, exactly that many named `... ok` rows and a terminal `OK`. `journey` also accepts a nonempty JSON array of unique named `{name, ok:true}` assertions. These legacy formats carry no internal candidate/check identity; the manifest and file digest provide that binding. They do not authenticate execution or prevent a dishonest producer from relabeling native results. A structured envelope additionally checks internal identity and outcome, but remains unsigned local evidence.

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

Bootstrap detects existing layout (`agents` vs `claude`), stack, runners, canonical QA maps/ledgers/criteria and `verify-*` skills before proposing new records; it never overwrites user files, adds dependencies, writes through symlinks or creates a parallel criteria registry. Check `projectName`, `layout`, `records`, `created`, `links`, `skipped` and `conflicts` from a dry run (see [Onboarding a repository (1B)](#onboarding-a-repository-1b) below).

Installer preflights all target paths, rejects symlinks/directories, backs up originals and modes, and atomically writes a prepared recovery manifest before editing targets. A unique backup directory is required. Each target replacement is atomic; a caught interruption restores originals. A killed process leaves the prepared manifest for `install.mjs --restore <backup>`. Restore is repeatable. This is process-interruption recovery, not a multi-file transaction for simultaneous readers or a power-loss durability guarantee. It preserves client-specific settings and never modifies settings files.

## Doctor, map parity and correction safeguards

Doctor requires canonical feature-map, correction-ledger and criterion records using the same discovery paths as bootstrap. It reports absent or empty records, missing verification skill/index files, and broken Markdown recipe links including `./`, nested paths and fragments. For noncanonical record locations adapt the project rather than creating a second registry. Map parity requires three nonempty, unique inventories of nonblank IDs; agreement among empty inventories never proves coverage.

Doctor also requires a discoverable non-placeholder `gate`, `grade`, `grader` or `review` script/Make target. It checks npm/pnpm aliases, alias cycles, command availability and direct interpreter script files without executing graders. This is static configuration inspection, not proof that a configured grader enforces independence or works at runtime. Missing dependencies can therefore produce a missing-grader issue even when a command is configured. Complex shell recipes may require project-specific adaptation.

Correction routing and validation share one rule: only literal `executable: false` selects a judgment-only defect. An omitted or malformed flag remains executable. Closing an executable correction requires literal boolean red/green proof and a ledger update; truthy strings cannot satisfy these fields.

## Portable runner result contract

`runPolicyChecks` passes `TRUST_LOOP_CONTEXT` (JSON task/runId/commit/expectedStages), `TRUST_LOOP_RESULT_DIR`, `TRUST_LOOP_STAGE` and `TRUST_LOOP_CHECK` to each command. Dedicated commands must write `<stage>-<check>.json` under that fresh result directory, using the check-v1 envelope above with `id` and `type` equal to the expected check class. Every assertion must additionally have literal `skipped: false`. Empty, skipped, failed, unrelated or stale results cannot pass. The runner retains raw command logs and copies validated producer bytes; it never turns exit zero into a synthetic passing assertion.

Combined commands run once and must produce each claimed stage/check file with matching identity. `assertOutput` and `verifyResult` are supplementary controls, not substitutes for typed results. Result directories are isolated per invocation so a prior command cannot provide another dedicated command's missing proof. Producers remain trusted local processes; this format does not authenticate honest execution.

Doctor's `staticallyWired` and `callers` identify supported static import/call patterns in native `.mjs` entrypoints. Comments, string examples and unused imports do not count. Unsupported wiring remains undiscovered and needs project-specific inspection. Static discovery never establishes enforcement: `enforced` remains false and `runtimeExecution` remains UNPROVEN until separately observed runtime checks. Live client skill selection and command execution require their own transcripts.

## Shared rules, project adapters and the plan/run/verify CLI

The six rules below are implemented once in shared code and run offline without Pstack. Rule IDs are stable policy names, independent of language, layout and native test names. Source revision for every rule: Pstack [`b504150`](https://github.com/backnotprop/pstack/tree/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills). The two formal-verification skills are not installed; only their checks are borrowed.

| Rule ID | Pstack source | Why it is a shared rule | Where |
|---|---|---|---|
| `correction.proof` | [Encode lessons in structure](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/principle-encode-lessons-in-structure/SKILL.md) | A correction closes only when a recorded run binds its ledger row to the exact case, the intended pre-fix failure (not a setup error) and a passing control. Booleans cannot attest that tests ran | `correct-check.mjs` `validateCorrectionProof`; the CLI reruns the case at the original revision with candidate tests overlaid |
| `boundary.validity` | [Type discipline](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/principle-type-system-discipline/SKILL.md) | A changed `typed` or `untrusted-input` boundary needs named valid **and** invalid example cases; dropping a field check must fail the invalid case | `obligations.mjs`, `rules.mjs` |
| `impact.coverage` | [Blast radius](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/blast-radius/SKILL.md) | Follows declared edges from changed producers to every reachable consumer once (cycles handled). Edges are the union of base and candidate, so deleting an edge cannot erase a requirement. Unresolved edges and consumers without behaviors are gaps | `adapter.mjs` merge, `obligations.mjs` |
| `behavior.proof` | [Test behavior](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/principle-test-behavior-not-implementation/SKILL.md) | Only the named assertions of the declared class count; unrelated successes are ignored. A behavior marked `safeguard` also needs fault evidence: a recorded variant killed by one of its assertions | `rules.mjs` |
| `model.scope` | [Create formal verification](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/create-formal-verification-skill/SKILL.md) | A model result must match the declared invariant and symbols, list assumptions, record bounds (for `bounded`), explore at least one state and reject a known broken variant with a counterexample. Bounded checks are labelled "not a proof" | `rules.mjs` |
| `model.freshness` | [Maintain formal verification](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/maintain-formal-verification-skill/SKILL.md) | Covered files and the event set are compared with the reviewed record **from the base adapter only**. Any drift stays `UNPROVEN` until a reviewed record lands, even if the candidate edits its own record | `adapter.mjs` merge, `rules.mjs` |

Supporting rules: `check.classes` (every required class has a mapped native command, exits 0 and emits nonempty, unskipped typed results), `classification` (changed executable paths outside every capability) and `adapter` (schema, unknown boundary kinds, unresolved edges). The plan named `routing.mjs`, `verify-map.mjs`, `runner-result.mjs` and `artifact-result.mjs` as hosts; the adapter-driven rules live in the new `adapter.mjs`, `obligations.mjs` and `rules.mjs` so the prompt-based router keeps its existing semantics. These checks validate selection, evidence and coverage. They never infer semantic adequacy from a case name or a hash; that still needs independent review.

### Property tests and fuzzing are separate

`untrusted-input` (declared, or detected from words such as *untrusted*, *malformed*, *decoder*) requires a full-stage `integration` contract and distinct deep `property` and `fuzz` checks; `variable-input` requires `property` only. `verify-map.mjs` discovers `property`, `fuzz`, `integration` and `contract` for npm and Make. `run-policy-checks.mjs` has no fuzz-for-property fallback, and `fuzz` is an evidence kind. A runner that only emits property evidence cannot satisfy fuzz.

### Adapter format (`.trust-loop/adapter.json`, schema `trust-loop/adapter-v1`)

```json
{
  "schema": "trust-loop/adapter-v1",
  "capabilities": [
    { "id": "decoder", "paths": ["src/decoder/**"], "boundaries": ["untrusted-input", "typed"],
      "behaviors": [{ "id": "decoder.requires-id", "class": "integration", "assertions": ["rejects a payload without id"], "safeguard": true }] },
    { "id": "report", "paths": ["src/report.mjs"], "checks": ["mutation"],
      "behaviors": [{ "id": "report.totals", "class": "unit", "assertions": ["report totals match"] }] },
    { "id": "ledger", "paths": ["src/ledger.mjs"], "boundaries": ["concurrency"],
      "model": { "id": "ledger-model", "invariant": "balance never negative", "symbols": ["post"], "events": ["post"], "files": ["src/ledger.mjs"],
                 "reviewed": { "revision": "<reviewed commit>", "events": ["post"], "files": { "src/ledger.mjs": "<sha256>" } } } }
  ],
  "edges": [{ "from": "decoder", "to": "report" }],
  "cases": { "decoder.valid": { "class": "integration", "assertions": ["accepts a complete payload"] },
             "decoder.invalid": { "class": "integration", "assertions": ["rejects a payload without id"] } },
  "commands": { "unit": "test", "static": "check", "integration": "contract", "property": "property", "fuzz": "fuzz", "model": "model", "mutation": "mutate" },
  "exempt": ["checks/**"],
  "ledger": "docs/corrections.md",
  "corrections": [{ "id": "R1", "ledger": "R1", "original": "<commit before the fix>", "class": "unit", "assertion": "decodes every field",
                    "controls": ["decodes the id"], "expectedFailure": "qty lost", "kind": "behavior-regression", "tests": ["checks/run.mjs"] }]
}
```

Boundaries: `untrusted-input`, `variable-input`, `typed`, `concurrency`, `external-integration`, `critical-invariant`. Classes: `unit`, `static`, `integration`, `browser`, `property`, `fuzz`, `model`, `mutation`, `replay`. Command values are npm script names or Make targets; nothing else is executed. Requirements are the union of the reviewed base adapter and the candidate; `exempt`, model `reviewed` records and existing `commands` mappings come from the base only (a candidate may map only classes the base leaves unmapped, so renaming a native command lands first as a reviewed adapter change). Every changed path except markdown-family docs, bare `LICENSE`/`NOTICE`/`AUTHORS`/`CHANGELOG` files and `.trust-loop/adapter.json` must match a capability or a base `exempt` glob; manifests, lockfiles, CI and build files included. `**/` matches whole path segments only. A project may add requirements (`checks`, extra behaviors); it cannot remove shared minimums. Corrections added by the candidate become `correction.proof` obligations.

Native runners receive `TRUST_LOOP_RESULT_DIR`, `TRUST_LOOP_CONTEXT` (`task`, `runId`, `commit`), `TRUST_LOOP_STAGE`, `TRUST_LOOP_CHECK` and `TRUST_LOOP_SEED`, and write one `trust-loop/check-v1` envelope per class into their own per-class result directory; an envelope for another class, or one without a completed exit-0 attempt for its class (timeout, signal, buffer overflow and unresolved commands count as incomplete), never passes. Assertion rows are `{name, ok, skipped, failure?: {kind: "assertion"|"setup", message}}`. Mutation envelopes may add `faults: [{behavior, variant, killed, killedBy}]`; model envelopes add `models: [{id, kind, holds, invariant, coveredSymbols, assumptions, bounds, statesExplored, brokenVariant: {id, rejected, counterexample}}]`. Preserve native seeds, corpus sizes and reproducers in the envelope.

### CLI

```sh
node scripts/trust-loop/trust-loop.mjs plan   --repo . --base origin/main [--worktree]
node scripts/trust-loop/trust-loop.mjs run    --repo . --base origin/main --task T1 --run-id r1 --out ../runs
node scripts/trust-loop/trust-loop.mjs verify --repo . --base origin/main --task T1 --run-id r1 --out ../runs
```

Exit codes: `0` proved, `1` demonstrated violation (`FAIL`), `2` insufficient evidence or configuration (`UNPROVEN`). `plan` emits canonical JSON (sorted keys and IDs, seven stage decisions, required classes, obligations, gaps, seed, CLI version and digest); identical inputs give identical bytes, and any gap exits 2. Changes are read NUL-separated from the merge base of `--base` and `HEAD`, so non-ASCII paths keep their capability and commits that land on base later add nothing. `--worktree` adds staged, unstaged and new non-ignored files for iteration; closure uses the committed diff. `run` resolves only adapter-mapped npm scripts or Make targets, executes them without a shell under a throwaway `HOME`, keeps every attempt (`attempt-N/receipt.json` with log and result digests) and never deletes earlier failures. `verify` ignores any submitted plan: it recomputes requirements from base and candidate, requires a clean tree, the same commit, base, recomputed plan digest and runner digest, and an unchanged, complete set of recorded result files, and writes `verdict.json` with mismatches, the attempt history and the next exact command. A planning success proves only that a plan was derived. No pass authorizes spending, merging or release.

### Portability suite and pinning

`tests/trust-loop/portability.test.mjs` feeds the same risks to an npm project and a Make project with different trees and command names (`tests/trust-loop/fixtures/portable-*.mjs`). Each of 17 controls (valid control and broken control per rule, unknown boundary, absent mapping, renamed file, skipped case, removed case, stale result, dirty tree) must produce identical normalized verdicts and exit codes on both, and every negative control exits nonzero.

`node scripts/trust-loop/bundle.mjs --rev <commit> --out <new dir>` archives the bundled paths at a commit, reruns the whole suite from the clean extraction with a throwaway `HOME` and writes `PIN.json` (revision, schema versions, CLI digest, bundle digest, counts and per-control verdicts). Pins are recorded in `docs/trust-loop-1a.md`. To upgrade a project, change its pin, rerun the shared controls and compare selected checks; roll back to the last reviewed pin on unexplained coverage loss. An incompatible adapter yields `UNPROVEN`.

### Client entries and skills

`entry-links.mjs` (dry run by default; `--apply --backup-dir <new dir>`; `--restore <dir>`) manages entries against one regular canonical `~/.agents/AGENTS.md`: exact relative links for Codex (active `CODEX_HOME`) and Gemini, a single `@~/.agents/AGENTS.md` import for Claude, or a generated entry (canonical plus `client-notes.md`, with digests) when client-only prose must stay at user priority. It refuses while the canonical file still names a retired contract alias, and refuses links through redirected parents, chains, loops, dangling or unexpected targets, unowned collisions and entries with unclassified unique lines. It reports a nonempty `AGENTS.override.md` and leaves it alone. The legacy block installer (`install.mjs`) no longer writes the canonical file. `clients.mjs` reports `sourceMode` (`link`, `import`, `generated`, `stale-generated`, `none`) from file types, link text and digests. `discovery.mjs` keeps the forced file-read challenge separate from `autoLoadProbe`, which names no instruction path and requires exactly one shared marker, the client and repo markers, no other client's marker and a plan-only stop. `skill-registry.mjs` classifies skills from their own registrations and prints the manual command menu.

**Skill catalog budget.** `docs/agents/skill-catalog.json` records, for every skill in `~/.agents/skills`, whether Codex and Claude list it automatically (`auto`) or not (`hidden`, with a reason), plus a budget of 13,500 description characters per client. `make catalog` (`skill-catalog.mjs --check`) reads the live home and exits 1 when a client is over budget or differs from the manifest (`should-hide`, `unlisted`, `missing`; an installer that re-adds a hidden skill shows as `should-hide`), 2 on an invalid manifest. Codex visibility: `~/.agents/skills` minus `[[skills.config]] enabled = false` in `~/.codex/config.toml` and `allow_implicit_invocation: false` in `agents/openai.yaml`. Claude visibility: `~/.claude/skills` entries that resolve into `~/.agents/skills`, minus `disable-model-invocation: true`; Claude-local skills and plugin skills are not counted. It reads `$HOME`, so it is not part of `make test` or the gate. Plan: `docs/plans/2026-12-21-skill-catalog-trim.md`.

`skill-catalog-apply.mjs --plan` lists the changes that would make the live home match the manifest; `--apply [--backup-dir DIR]` (default `~/Archive/skill-catalog/<time>/`) first saves `~/.codex/config.toml` and a `record.json` of every change, then adds `[[skills.config]] enabled = false` blocks for hidden skills, removes such blocks for skills listed as `auto`, and removes or creates `~/.claude/skills` links into `~/.agents/skills`. Every other byte of `config.toml` is kept; local Claude folders, foreign links, a `~/.claude/skills` that is itself a link, and `openai.yaml` policies are reported as `blocked` (exit 1), never changed. A second apply changes nothing and writes no backup. `--restore DIR` returns `config.toml` and the links byte-identical to the backup, and refuses if either changed after the apply.

**JUnit runners (Vitest, pytest, others).** `junit-check.mjs <class> <report.xml> -- <command> [args…]` deletes the report, runs the command without a shell, then translates the JUnit XML into one check-v1 envelope (same shape as `node-check.mjs`). Bind it in an npm script or Make target, for example `node <pin>/scripts/trust-loop/junit-check.mjs unit reports/unit.xml -- npx vitest run --reporter=junit --outputFile=reports/unit.xml` or `… -- uv run pytest --junitxml=reports/unit.xml`. The envelope fails when the command exits non-zero, the report is missing (an earlier file never counts) or has zero cases; `problems` says why. Skipped cases stay `skipped: true`, so they never prove a behavior. `failure.kind` is `setup` for pytest `<error>` (fixture and collection errors), file- or suite-level Vitest failures (imports, `beforeAll`) and import or syntax errors, otherwise `assertion`. A Playwright report (root `<testsuites id=…>`) writes `<failure>` only for `expect()` mismatches and `<error>` for timeouts and thrown errors, so there `<error>` is `assertion` unless it is environmental (`Executable doesn't exist`, `browserType.launch` or `browserType.connect` failures, `net::ERR_CONNECTION_REFUSED`), which is `setup`. Fixtures in `tests/trust-loop/fixtures/junit/` are real pytest 9.2, Vitest 5.1 and Playwright 1.66 output.

**Checks without a report (type checkers, linters).** `exit-check.mjs <class> <assertion name> -- <command> [args…]` runs the command without a shell and records its exit status as one named assertion in a check-v1 envelope: exit 0 passes, any other exit is an `assertion` failure, a command that cannot start is a `setup` failure. Example: `… exit-check.mjs static "typecheck passes" -- npm run typecheck`.

**Stryker mutation runs.** `stryker-check.mjs [--adapter <adapter.json>] <report.json> -- <command> [args…]` deletes the report, runs the command without a shell (for example `… stryker-check.mjs --adapter .trust-loop/adapter.json reports/mutation.json -- npx stryker run`, with `reporters: ["json"]` and a matching `jsonReporter.fileName`), then writes one class-`mutation` envelope (stage from `TRUST_LOOP_STAGE`, default `deep`). It has exactly one assertion row: `mutation score meets break threshold` passes when the score `(Killed + Timeout) / (Killed + Timeout + Survived + NoCoverage)` reaches `thresholds.break` (the failure reads `mutation score 82.35% is below break 85`), or `mutation score recorded (no break threshold)` when the break is null or absent. CompileError, RuntimeError, Ignored and Pending mutants are excluded. The envelope adds `mutation: {score, break, counts, files}` with overall and per-file scores rounded to two decimals. A missing report, invalid JSON or zero mutants fails with `problems`, as does a non-zero Stryker exit. With `--adapter`, `faults` carries one variant per Killed mutant in a file matching a capability's `paths`, for each `safeguard` behavior of that capability, whose killing tests include one of the behavior's declared assertion names (`killedBy` keeps only those names; test names come from the report's `testFiles`). A mutant killed by a runtime crash (`statusReason` matching `TypeError`, `ReferenceError`, `RangeError`, `Cannot read properties`, `is not a function`, `is not iterable` or `is not defined`) is not a variant, because a hollow test that only calls the code is "killed" when the mutant makes the call throw; a missing or empty `statusReason` still counts. Limitation: Stryker records one `statusReason` per mutant even when several tests kill it under `--disableBail`, so the filter can misattribute a crash or an assertion reason to the wrong test; it is an approximation, since exact attribution would need per-test results that the JSON report lacks. A safeguard with no such mutant records no fault, so `behavior.proof` reports UNPROVEN. Run Stryker with `--disableBail` (or `disableBail: true`) when a safeguard is bound: by default Stryker stops at the first killing test, so `killedBy` names only one test and a safeguard's own test can go unrecorded when another test runs first. Survivors are never emitted as fault variants: projects keep documented survivors, and each would FAIL the rule, while the break threshold already bounds them. Usage errors and an unusable adapter exit 2. Fixtures in `tests/trust-loop/fixtures/stryker/` are a real StrykerJS 10.1.1 report (vitest runner, including a hollow test killed only by `TypeError` crashes) and a matching adapter.

## Blocking gate for this repository

`~/.agents` binds itself through `.trust-loop/adapter.json` and `Makefile`. `node-check.mjs <class> <files…>` runs node:test files and writes a check-v1 envelope (`node-reporter.mjs` collects named assertions); `static-check.mjs <paths…>` checks module syntax, JSON and adapter validity. `make gate BASE=<rev>` runs `trust-loop.mjs run` then `verify`; `verify`'s exit (0 proved, 1 FAIL, 2 UNPROVEN) is the gate's. `.githooks/pre-push` (enabled with `git config core.hooksPath .githooks`) runs the gate against `origin/main` on a clean tree, and `.github/workflows/trust-loop.yml` runs it in CI. A base without an adapter is UNPROVEN by design. Third-party skills are untracked, so the Pstack content check skips visibly in a clean clone.

**Skill checkout guard.** Third-party skills are untracked, so a checkout or pull that crosses a commit which stopped tracking them deletes their files (this happened on 21 December when pulling the PR #16 merge). `.githooks/post-checkout` and `.githooks/post-merge` run `skill-guard.mjs <prev> <new>`: it lists each skill with a file deleted between the two commits that is now missing from disk, and prints `git -C <repo> restore --source=<prev> --worktree -- skills/<name>…`. The restored files stay untracked; run `make parity` afterwards. The hooks never write and always exit 0.

## Onboarding a repository (1B)

Onboarding is a shared procedure; each repository owns its rules, verification recipe and executable tests. The repository must select, execute and verify checks even when no agent skill is loaded.

### 1. Inspect before writing

Run read-only discovery from the target checkout before changing anything:

```sh
git status --short --branch
node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo "$PWD" --dry-run [--gemini] [--name <project>]
node ~/.agents/scripts/trust-loop/doctor.mjs --repo "$PWD"
```

Review `projectName`, `layout`, `runners`, `records`, `created`, `links`, `skipped` and `conflicts`. `bootstrap.mjs` exits `1` when any conflict is reported, and `doctor.mjs` exits `1` on any issue. Apply writes only on an approved setup branch or owned worktree.

### 2. Establish one project source and one recipe

**New repository layout** (default when no canonical `CLAUDE.md` or local `CLAUDE.md` pointer exists):

```text
AGENTS.md                                  maintained rules (invariants, quick/full commands, evidence, permissions)
CLAUDE.md                                  @AGENTS.md
GEMINI.md                                  optional (--gemini): @./AGENTS.md
.agents/skills/verify-<project>/
    SKILL.md                               launch, doctor, drive, evidence, cleanup
    features/README.md                     capability index or link to existing map
.claude/skills/verify-<project>            relative symlink -> ../../.agents/skills/verify-<project>
verification/
    feature-map.md                         only if no canonical map exists
    corrections.md                         only if no canonical ledger exists
    criteria.json                          only if no canonical criteria registry exists
```

- **Stable project name**: pass `--name <project>` when needed. Otherwise `bootstrap.mjs` infers from `package.json` `name` (stripping `@scope/`), then `pyproject.toml` `[project]` `name`, then directory basename, sanitized to lowercase `[a-z0-9-]+`. That name stays stable across renamed worktrees.
- **No developer paths**: never point a committed instruction file, recipe or symlink at `~/` or an external directory.
- **Symlink safety**: before any write, `bootstrap.mjs` preflights every destination's ancestors up to the repository root (a symlinked or escaping ancestor is a conflict and aborts all writes; files are created exclusively), and `doctor.mjs` validates `SKILL.md`, `features/README.md` and decoded recipe links by realpath. Both refuse symlinked skill parents (`.agents`, `.agents/skills`, `.claude`, `.claude/skills`), dangling or wrong-target links, occupied destinations and symlinked regular files (including dangling symlinks at `AGENTS.md` or `GEMINI.md`). New links are verified with `realpath` containment inside the repository root. If `.agents/skills/verify-<name>/SKILL.md` already exists, bootstrap preserves it without duplicating `verify-<app>` and validates or creates its `.claude/skills/verify-<name>` link.
- **Existing repository preservation**: when `CLAUDE.md` exists without starting with `@AGENTS.md` / `@./AGENTS.md` (or `AGENTS.md` points to local `CLAUDE.md` while `CLAUDE.md` is absent), bootstrap keeps `CLAUDE.md` canonical, never creates reciprocal imports, and writes `@./CLAUDE.md` if `--gemini` is passed. Existing real `.claude/skills/verify-*` directories (and their `.agents/skills/verify-*` link direction) are preserved with zero new skill files or links. `doctor.mjs` flags broken imports (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), `reciprocal-pointer`, `broken-skill-link` and `unsafe-skill-link`.

### 3. Connect the native runner and adapter

Map changed paths, capabilities, dependencies and native cases in `.trust-loop/adapter.json` (`trust-loop/adapter-v1`; see format above). Apply every matching row in addition to the repository baseline:

| Trigger | Required checks | Observable proof |
|---|---|---|
| Every code change | Static checks + unit/integration tests | Forbidden imports fail; real adapter exercises temporary state |
| Variable inputs, normalization or batches | Property-based testing (PBT) | Seeded valid inputs/retries preserve invariant; record seed, count and reduced failure |
| Untrusted bytes, JSON or external payloads | Contract + **separate** PBT and fuzzing | Malformed inputs get controlled rejection with zero writes; valid controls pass; separate `property` and `fuzz` envelopes |
| Retries, concurrency or cancellation | Bounded model + mutation | Enumerated schedules match independent oracle; record actions, bound, visited count and shortest failing schedule |
| Critical guard or regression | Targeted mutation | Removing the guard kills the named assertion (not compile error, timeout or unrelated failure) |
| Provider protocol or incident | Contract + offline replay (twice) | Synthetic responses replayed twice match shape, call count, order and final effects |
| Replacement algorithm or stable output | Differential or golden tests | Compare to reference or reviewed snapshot; never auto-refresh expected output |
| User-visible journey | Playwright E2E (or recorded exclusion for headless services) | Mapped desktop and mobile assertions and traces; convert discoveries into fixed regressions |

Pin the reviewed runner (`bundle.mjs` -> `PIN.json`) for local verification and CI so CI never depends on `~/.agents`. `doctor.mjs` validates `.trust-loop/adapter.json` with `validateAdapter` and checks static callers across `Makefile`, `package.json` scripts, `.githooks/`, `.github/workflows/*.{yml,yaml}` and `scripts/{gate,complete,verify,publication}.{mjs,ts,py}` (ignoring comments), emitting `invalid-policy` or `unwired-policy` as needed while keeping `enforced: false` and `runtimeExecution: 'UNPROVEN'`.

### 4. When a required test is missing

Run this loop on every approved onboarding or behavior change (a planning-only request stops at the gap report):

1. **Detect**: compare selected obligation IDs against the adapter, discovered cases and changed behavior; report each missing mapping, target or case with its source path, reason and rerun command.
2. **Create or extend**: reuse the nearest suite or add the missing cases, synthetic fixtures, generators or model and register their exact case names in the same change.
3. **Prove sensitivity**: capture the expected pre-fix failure (or break the guard in a disposable copy for coverage-only gaps) alongside a passing control. Setup errors and stubs never satisfy a requirement.
4. **Recheck**: run focused targets, retain reduced failures as regressions, recompute against the final diff and run full verification on the clean candidate.

### 5. Rollout, rollback and completion checklist

Compare the new runner in report-only mode before activating blocking gates; existing gates remain in force. Obtain independent review and explicit owner approval before activating new gates. To roll back, restore the previous reviewed policy/adapter and owned links, retain failed run reports and keep removed coverage visible as `UNPROVEN`.

- [ ] Empty repo gets one source (`AGENTS.md`), one recipe (`.agents/skills/verify-<project>/`) and one relative Claude symlink; existing repo preserves custom paths and link direction; rerun in a renamed checkout produces `created: []`, `links: []`, `conflicts: []`.
- [ ] Every supported client reads the same invariant and recipe in a fresh authorized session (missing clients stay `UNPROVEN`).
- [ ] An untrusted decoder change requires both PBT and fuzzing; removing either, relabeling property as fuzz or submitting zero cases blocks verification.
- [ ] Missing required checks are detected, created, shown sensitive to the defect and green on rerun without duplicate cases.
- [ ] A deliberate defect fails for the right reason, and clean-checkout CI runs without `~/.agents`.
- [ ] Rollback restores the prior reviewed policy while retaining failed evidence and marking removed coverage `UNPROVEN`.

## Canonical instructions and cutover (20 December 2026)

`~/.agents/AGENTS.md` is the always-loaded core (≤ 6,800 bytes, `context-budget.test.mjs`); `docs/closure.md` and `docs/engineering.md` are read on demand. Codex links to the core and Claude imports it once (`entry-links.mjs`, with `--classification client=docs/agents/<client>-line-classification.json` binding a reviewed line classification to the entry's exact bytes). `skill-parity.mjs` (`make parity`) checks managed skills against `.skill-lock.json`.
