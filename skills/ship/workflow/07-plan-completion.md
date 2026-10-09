# Step 7: Active-stage work-item and receipt gate

Plan completion is proven by the approved active-stage work-item packet and exact receipts, never by checkboxes, keywords, modification times, or a diff grep.

## Resolve the packet

Use the explicit plan/index/packet paths supplied by the user or the workstream's explicit handoff. Do not scan for a recent plan. In stage mode, an absent packet blocks shipping.

For ordinary non-stage shipping, preserve the ordinary plan audit. If no plan file exists, skip this step silently without requiring an explicit caller declaration. When an ordinary plan exists, audit it under the established non-stage workflow; do not apply the staged packet gate below.

Require the active packet's gate hook: `GATE_ARGV`, `GATE_CWD`, contract path, receipt path,
evidence root, and expected typed schema/status/plan, packet, and contract digests. Execute the packet's exact read-only gate
from `GATE_CWD` by passing the `GATE_ARGV` array directly; do not
reconstruct a shell string. Exit must be zero. Parse the result and require the expected schema,
`ready` status, exact digests, and an empty typed issues array. A nonzero exit, malformed or
missing result, typed issues, non-ready status, or digest mismatch blocks Ship.

When the packet supplies a capture or precommit hook, retain its literal argv, cwd, result path,
expected typed result, and byte bindings without substituting version-specific paths. The capture
helper executes the unchanged `GATE_ARGV`, writes the exact stdout bytes to the packet result path,
and must refuse symlinks. Keep the SHA-256 of those exact stdout bytes in this Ship invocation's
memory through step 13; a restart reruns this step. Require every packet-declared receipt,
evidence, authenticated-comment, session, installation, and digest binding. A missing hook,
capture mismatch, or helper refusal blocks the staged route.

## Validate the active stage

Require:

- `implementation-plan/v1` plan/index digest and approved packet digest;
- exact active stage ID, work-item IDs, requirement IDs, owned paths/hunks, non-goals, and integration target;
- structural readiness plus resolved cold-implementer and cross-stage findings;
- one actual passing test receipt for every applicable work item, naming discovered test, command, exit/result, code/source/plan digest, and evidence path/digest;
- required visual/data review receipts and exact acceptance reference;
- current status: not `stale`, `changed`, or `conflict` after receipts were captured.

Compare IDs and digests exactly. A future umbrella checker, timestamp, skipped test, fixture labelled live, missing artifact bytes, or unbound receipt does not close an item.

Any missing, failed, stale, changed, or conflicting binding stops Ship and returns its work-item/receipt ID. Scope deferral requires a newly approved packet; Ship does not rewrite the plan or ask to waive the gate.

No file-content mutation may follow a passing gate. If a hook, formatter, generated-file update, version change, changelog edit, TODO edit, or review fix changes the candidate afterward, invalidate the result and return to the approved ownership-amendment and final-evidence route before commit.

Staged shipping continues to [13-commit.md](13-commit.md). Ordinary non-stage shipping continues to [08-pre-landing-review.md](08-pre-landing-review.md).
