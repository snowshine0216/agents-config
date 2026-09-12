<!-- Plan structure for the plan gate (CLAUDE.md SOP step 2). Sections marked (required) must appear. -->

# Plan: <title>

## Context (required)
<!-- What exists today, grounded in file:line references. What triggered this work. -->

## Decisions likely to change (required)
<!-- The blog-post insight: document the decisions MOST LIKELY to change — data models,
     interfaces, UX flows, file locations. For each: the choice made, the alternative
     rejected, and the cost of reversing later. These are what the reviewer should
     actually scrutinize. -->
| Decision | Chosen | Alternative | Reversal cost |
|---|---|---|---|

## Assumptions & open questions (required)
<!-- Anything assumed about the user's intent, depth bar, conventions, or environment.
     Open questions block implementation until answered. -->

## Out of scope (required)
<!-- What this deliberately does not do. -->

## Numbered work items (required)
<!-- Write one implementation-plan/v1 index using the implementation-plan skill's work-item
     contract. Every item has stable ID/requirement traceability, exact existing owners and current
     evidence, a named RED test with concrete outcome, GREEN files/functions/callers/consumers,
     field/identity/state/unknown/compatibility contracts, literal verification, rollback,
     typed dependencies, and open decisions. Link focused specifications from their owning item.
     A/E tables do not replace numbered work items. -->

1. **<S1.1 — outcome>** — requirements: <R1>; packet: `<work-items.json>#<item>`

## Planning readiness reviews (required)

### Cold implementer review
<!-- Independent report: issue IDs, affected work items, material decisions still needed,
     source/code evidence, authority, disposition, and resolution evidence. -->

### Cross-stage contract review
<!-- Independent report: reconcile DTOs, semantic identities/definitions, sources, states,
     consumers, test discovery, migration/rollback, and integration order across stages. -->

`open-material` blocks implementation. Checker success and completed A/E tables are supplementary;
both independent reviews and authoritative resolution are required.

## Stage closure gate hook (required for staged work)

<!-- Store an executable, read-only Stage closure gate hook in the approved packet. This packet gate hook
     contains a literal argv array, cwd, contract path, receipt path, and evidence root. Its expected typed result names
     the schema, status, and exact plan, packet, and contract digests, plus an empty issues array.
     Ship and stage-done pass the argv array directly from cwd after implementation, tests, evidence
     capture, and user acceptance; Implement verifies the hook is present but does not execute it
     before code. Use no shell string and never infer a command
     from prose, repository conventions, or filenames. A missing field, nonzero exit, malformed
     result, non-ready status, nonempty issues, or digest mismatch blocks the decision point. -->

```json
{
  "argv": ["<executable>", "<script>", "--stage", "<stage-id>", "--contract", "<exact-contract-path>", "--receipt", "<exact-receipt-path>", "--evidence-root", "<exact-evidence-root>"],
  "cwd": "<exact-repository-root>",
  "contractPath": "<exact-contract-path>",
  "receiptPath": "<exact-receipt-path>",
  "evidenceRoot": "<exact-evidence-root>",
  "expected": {"schema": "cdt-stage-gate-result/v1", "status": "ready", "stageId": "<stage-id>", "gate": "stage-evidence", "planSha256": "<sha256>", "packetSha256": "<sha256>", "contractSha256": "<sha256>", "issues": []}
}
```

---

<!-- ======================= SINGLE-STAGE WORK ends here ======================= -->
<!-- Use `## Steps` + `## Verification` below and delete the Stages section.
     Multi-stage work deletes `## Steps`/`## Verification` and uses `## Stages` instead. -->

## Steps
<!-- Files touched, ordered steps. -->

## Verification (required)
<!-- Same two-table shape as a stage's verification, below. Automated checks are blocking;
     eyeball checks are the ones only a human can settle. No "should work". -->

### Automated checks (blocking)
<!-- Runs unattended. Every row must pass or the stage cannot close. The command must be
     literally runnable — no placeholders, no "run the tests". The pass criterion must be
     checkable without judgement: an exit code, a count, a status code, a string present. -->

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | <what it proves> | `<exact command>` | <exit 0 / 0 failures / HTTP 200 / matches X> |

### Eyeball checks (human, evidence pre-captured)
<!-- The things a command cannot settle: does it *look* right, read right, feel right.
     `/stage-done` captures each Evidence artifact before asking you, so you confirm from
     the artifact rather than going and driving the app yourself.
     "How to get there" must be reproducible by someone with no context — a URL, a CLI
     invocation, a file path. "What good looks like" must be specific enough to fail:
     "no overlap, labels legible at 1280px" not "looks fine". -->

| # | What to look at | How to get there | What "good" looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | <the thing> | <URL / command / file> | <specific, falsifiable> | <path the skill writes> |

---

<!-- ======================= MULTI-STAGE WORK ======================= -->

## Stages (required for multi-stage work)

**Integration branch:** `<branch>` — the long-lived branch; its worktree survives every stage.
Stage sub-branches are `<branch>-s1`, `<branch>-s2`, … Each is PR'd into the integration branch
and closed with `/stage-done`. The integration branch PRs to the base branch once, at the end.

### Stage <N> — <name>

**Milestone:** <one observable sentence. What is *true* when this stage is done — a state a
third party could check, not an activity you performed. "Job list paginates at 50/page with
working next/prev" not "implemented pagination".>

**Branch:** `<integration>-s<N>`

**Files touched:** <paths>

**Work items:** <exact IDs from the implementation-plan/v1 index>

**Verification — automated (blocking)**
<!-- Runs unattended. Every row must pass or the stage cannot close. The command must be
     literally runnable — no placeholders, no "run the tests". The pass criterion must be
     checkable without judgement: an exit code, a count, a status code, a string present. -->

| # | Check | Command | Pass criterion |
|---|---|---|---|
| A1 | <what it proves> | `<exact command>` | <exit 0 / 0 failures / HTTP 200 / matches X> |

**Verification — eyeball (human, evidence pre-captured)**
<!-- The things a command cannot settle: does it *look* right, read right, feel right.
     `/stage-done` captures each Evidence artifact before asking you, so you confirm from
     the artifact rather than going and driving the app yourself.
     "How to get there" must be reproducible by someone with no context — a URL, a CLI
     invocation, a file path. "What good looks like" must be specific enough to fail:
     "no overlap, labels legible at 1280px" not "looks fine". -->

| # | What to look at | How to get there | What "good" looks like | Evidence artifact |
|---|---|---|---|---|
| E1 | <the thing> | <URL / command / file> | <specific, falsifiable> | <path the skill writes> |

**Coverage map**
<!-- THE comprehensiveness check. Split the Milestone into its separate claims, one row each,
     and name the A#/E# rows that prove each. A claim with no row is an untested claim —
     either add a check or cut the claim from the milestone. A stage whose map has an empty
     right-hand cell is not ready to implement. -->

| Milestone claim | Proven by |
|---|---|
| <claim 1> | A1, E1 |
| <claim 2> | A2 |

<!-- RULES enforced at the plan gate and re-checked by /stage-done:
     1. Every stage has >= 1 automated row, or an explicit line: "Automated: none — <why>".
     2. Every stage has >= 1 eyeball row, or an explicit line: "Eyeball: none — <why>".
        (Pure-refactor and library-internal stages legitimately have none. Say so out loud;
        silence reads as an oversight.)
     3. Every Milestone claim appears in the coverage map with at least one A#/E# reference.
     4. Automated rows never depend on a human ("check that it looks right" is an E row).
        Eyeball rows never restate something a command already proves (that's an A row).
-->
