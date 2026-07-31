---
name: blind-spot
description: Run a blind-spot pass before starting work in an unfamiliar domain or codebase area — enumerate the user's likely unknown unknowns with why-it-matters and a resolving action for each. Use when the user says "blind spot", "/blind-spot", "what am I missing", "what don't I know", or is about to start work in an area they admit they don't know well.
---

# Blind-Spot Pass — surface unknown unknowns before starting

Purpose: before work begins, enumerate the things the user doesn't know they don't
know — the quadrant that produces multi-day sagas (e.g. browser crash handling,
admission-webhook invariants) when discovered mid-flight.

## Inputs

1. **The task/area** (from the argument or conversation). If absent, ask.
2. **Expertise level** — check memory/user-profile and the conversation first; only
   ask if genuinely unknown. Calibrate: an expert in QA automation may still be a
   novice in this repo's auth module.

## Procedure

1. **Explore before opining.** Spend real effort in the target area: read the
   relevant modules, configs, tests, recent git history, existing playbooks/ADRs/
   HANDOFFs. Dispatch an Explore subagent when the area spans more than ~5 files or
   multiple naming conventions; otherwise explore inline. A blind-spot list written
   without exploration is generic filler — worthless.
2. **Enumerate blind spots in four categories**, 2-5 items each, each with
   *why it matters here* and *a resolving action* (read file X, ask person/question Y,
   prototype Z, add guard W):
   - **Codebase facts** you likely don't know (conventions, invariants, load-bearing
     hacks, who else consumes this).
   - **Quality dimensions** likely to bite later (robustness, idempotency, env quirks,
     failure recovery, permissions) — the "done but breaks on Tuesday" class.
   - **Decisions you don't know you're making** — defaults you'd silently accept
     (data model, interface shape, file locations): product/design choices that are
     expensive to reverse later.
   - **Model/tooling behavior** — wrong guesses Claude or the toolchain will make at
     execution time in this run (ambiguity filled with industry defaults). File a risk
     here only if it isn't already listed as a category-3 decision.
3. **Rank.** End with **"Resolve these 3 before starting"** — the highest
   risk-times-likelihood items, each with its resolving action inlined.

## Rules

- Ground every item in something observed (a file, a commit, a past incident from
  memory/HANDOFFs). No item may be a platitude that applies to any project.
- If exploration reveals the area is already well-covered (golden example, playbook,
  domain skill) OR the task is narrowly scoped, say so and shrink the list rather than
  padding it. Fewer, sharper items beat hitting the 2-5 count.
- This skill produces an assessment only — do not start implementing.
