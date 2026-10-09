# Steps 1–3 — Verify and accept the milestone

## Automated receipts

Run every active-stage A-row in this turn. For each expected test, record work-item/requirement IDs, literal command, discovered test name/count, exit/result, code/source/plan/packet digests, output path, and output digest.

Zero discovered tests, skips, stale outputs, fabricated counts, fixture-as-live claims, absent artifact bytes, failed results, or changed/conflicting identity block closure. An umbrella command supplements rather than replaces named tests.

After the runs, compare the packet status and candidate digests again. `stale`, `changed`, or `conflict` returns to plan review before any merge.

For a v1 packet, retain the checks above unchanged. A v2 packet may reuse a receipt only when its immutable artifact bytes hash correctly, its complete dependency manifest matches the current manifest, and every ordered delta links by canonical digest to independently observed Git changes. Treat the original commit and tree as provenance. They do not invalidate unchanged proof by themselves. Ignore submitter booleans such as `validated` or `unaffected`; the validator derives reuse from artifact hashes, manifest digests, authoritative change coverage, and an accepted independent review.

Classify the exact changed paths against evidence manifests. Rerun the A-rows whose declared inputs changed and preserve verified receipts and acceptance for unchanged manifests. Any uncovered path, missing dependency, manifest mismatch, broken delta link, absent artifact byte, or unreviewed disposition blocks closure. Do not respond to an unrelated commit by recapturing every artifact.

## Human evidence

Capture every E-row at its declared path before requesting acceptance. Record artifact SHA-256, producing action, exact good-result criterion, and the plan/packet identity it represents. A missing or uncaptured required visual blocks merge; it cannot be accepted blind.

For v7, display each of the six named evidence rows and its exact artifact bytes/digest to the owner. Inspect six actual owner messages, one for each row, and record distinct `user-message:` references matching the ordered row IDs. Assemble a draft receipt with those six references, pending `freshSessionUserRef`, and `attestationCommentId: 0`. Run the exact gate to obtain a typed blocked preview carrying the computed `evidenceSha256`; check the candidate, artifact, automation, installation, and row validations before presenting that digest. A failed prerequisite stops here.

## One confirmation

Present one packet containing:

- all A-row commands, exact results, receipt paths/digests, and work-item coverage;
- all E-row artifact links/digests and falsifiable criteria;
- milestone coverage map, deviations, and unresolved claims;
- exact source branch, integration target, plan/packet digest, and handoff path.

Ask the user to accept or reject that exact packet. Rejection or any unresolved required evidence leaves the stage `open`. Acceptance records the user-message reference and binds one `evidenceSha256` plus all six dispatch session/transition fields. Proceed only while every identity remains unchanged.

For v7, the step-3 aggregate owner acceptance must name the draft preview's computed `evidenceSha256`, static packet, clean candidate revision, and seven session/transition values. Use that same actual owner-message reference as `closure.freshSessionUserRef`. After acceptance, create the owner-account comment with the ordered six row references and accepted values; fetch its authenticated ID/body/metadata. Put its positive ID and the fresh reference into the final ignored receipt. Compare the comment body to the six row messages and aggregate acceptance before running the final ready gate. A changed message, comment, or receipt returns closure to evidence review.

## Final packet gate

Invoke the packet's exact gate from its cwd with the literal argv array after user acceptance and before merge. Require exit zero and parse the typed result. Compare its `evidenceSha256` and seven flattened boundary fields directly: `personalInstallationDigest`, `rootSessionId`, `sessionIdentityAssurance`, `freshSessionUserRef`, `sessionObservabilityLimit`, `handoffPath`, and `transitionReceiptPath`. They, the schema, `ready` status, plan/packet/contract digests, and empty issues must equal the hook and accepted packet. Do not construct or trust a separate nested binding object.

For `host-provided`, require a nonempty `rootSessionId` and exact null `freshSessionUserRef`/`sessionObservabilityLimit`. For `operator-attested`, require null `rootSessionId`, a `user-message:` reference, and a nonempty observability-limit statement. Any omission, nonzero exit, malformed result, nonempty issues, non-ready status, or binding mismatch leaves the stage open. Preserve these six fields and `evidenceSha256` through the external checkpoint, handoff, and transition receipt.

For v7, compare the seven flattened values to the ignored receipt's exact `closure` object and the packet's static session/installation policy. Compare the final raw receipt SHA-256 to the gate result's `receiptSha256`. Require `attestationCommentId` and authenticated comment metadata to match the receipt; the tracked hook supplies only static identities. The gate result's computed evidence digest must equal the aggregate owner acceptance. Run the packet's literal read-only `step13Hook.argv` after the ready gate and again immediately before merge; require its typed `verified` result and the same existing `HEAD`. The helper refetches the comment and recomputes installed skill-tree and artifact digests. A changed comment, installed file, receipt, result, or artifact blocks the next boundary.

For v1, any post-gate change invalidates the packet. Before another closure attempt, obtain an approved ownership amendment and rerun tests, independent reviews, visual evidence, user acceptance, and this gate. Do not preserve an earlier approval across changed file content, generated output, version metadata, changelog, TODO, or review fix.

For v2, append a reviewed hash-linked delta, rerun affected claims, retain only manifest-identical proof, compose a new frozen execution packet, obtain aggregate acceptance, and rerun the gate. A changed claim never inherits an earlier approval.
