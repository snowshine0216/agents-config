# Migration verification

Executed on 2026-10-09 against the active feature branch.

- Personal main and origin/main both resolve to0ef7223; active branch includes it. Local original state checkpoint7a1f459 is retained.
- Codex and Claude each have one active Matt1.3.1 plugin with27promoted skills, byte-identical to b0618bc. Requested implement-spec/pr/retro present;31legacy bindings archived and disabled outside discovery.
- Historical Codex 0.161 session selected implement-spec/retro/Ship and offered pr from actual runtime catalog; brainstorming, implementation-plan and stage-done absent. One combined acceptance and owned worktree policy read in real session.
- Snapshot checker19tests passed;338files and41deletion records restored/compared, modes/refs/metadata verified.
- Full legacy restoration checker7tests passed, including sanitized truncated-archive and missing-path failures. Exact-original recovery and actual ephemeral Codex legacy discovery verified; temporary fixtures removed.
- Git ownership helper13actualGitfixtures passed, including concurrent commit serialization, nested default protection, dirty/foreign/symlink denial and cleanup repair.
- Historical diagnosis-package/evidence checks3tests passed; these preserve old proof artifacts rather than certify new routing.
- Live3ticket Matt implement-spec probe used actual implementer/merger agents and independent Standards/Spec review, passed40integratedtests plus8independent acceptance assertions, closed3localtickets and removed3ownedworktrees. Main was unchanged; one trailing blank line in a probe evidence file was reported as a nonfunctional limitation.
- Live RCA-only probe classified supported zero failure product-code, current mechanism established, no regression evidence; source remained unchanged.
- Live requested-fix probe executed RED zero tests, minimal repair,5GREENtests, original CLI replay and negative inputs, independent review, local fixture commit and clean checkout. No publication or external service use.
- Canonical local Ship passed official Codex skill validation; Claude explicit-only wrapper uses the same source.

Raw execution events, test logs, fixture Git repositories and private runtime-before snapshots are under /Users/snow/.agents-archive/2026-10-09-matt-single-route. The JSON receipt binds actual checked revisions. Controlled fixtures demonstrate the route; they are not production application QA.

The retired workflow's original115/120passing tests (5failures) are preserved as historical evidence; archival does not claim that old process was healthy. Claude custom marketplace auto-update is off by default; manual native update and optional UI enablement are documented. Current configuration checkout stays on its feature branch until integrated.

Concurrent adoption/commit-recovery additions to the shared Git helper are excluded from this migration review. The staged helper baseline, rather than those additions, is the verified implementation.

Final exact-index verification copied only the reviewed scripts and three test modules into a temporary tree: 39/39 Python tests passed. Foreign adoption/recovery modules and tests were excluded. The temporary tree was removed; the actual output is in `exact-staged-tests.log` in the private archive.

Release-time Codex 0.162 verification: the native plugin read endpoint reports 27 enabled namespaced skills, including `mattpocock-skills:retro`, `mattpocock-skills:pr` and `mattpocock-skills:implement-spec`. Bare `$retro` returned unavailable; a separate actual `$mattpocock-skills:retro` invocation selected the installed cache source successfully. This supersedes the old shorthand for current invocation guidance. Raw RPC/CLI events are private release evidence.

Release review removed adoption-only documentation from the candidate because its implementation belongs to the other task and is uncommitted. Restoration now imports its own sibling snapshot helper, with a RED/GREEN regression proving it cannot borrow the live checkout helper.
