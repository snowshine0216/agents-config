# Phase 0 — Intake

≤ 1 turn. Goal: lock the inputs and the mode before any disk writes.

## Steps

1. **Read the target in full.** If it's a file, read the whole file. If it's a chat description with no file, treat as one informal spec.
2. **Select the runtime and resolve role bindings** using [runtime.md](runtime.md). Persist `Runtime:` and `Role bindings:` in `MASTER-PLAN.md` as soon as that file is created.
3. **Detect the mode AND the project type (web vs non-web). State the inference in one line so the user can correct silently in their next message if wrong.** (See "Mode detection" and "Project-type detection" below.)
4. **Detect the feature branch to ship into:**
   - User-named branch wins — **but** if the named branch is protected (see [protected-branches.md](protected-branches.md) → "Protected branch list"), only honor it if the user's invocation in this turn also contained an explicit opt-in phrase like *"merge to main"*, *"land on master"*, etc. (see "Explicit-opt-in detection" in that doc). Without the opt-in, treat the named branch as the *base* for synthesis, not the feature branch itself
   - Else if `git status` shows a non-default, non-protected branch, use it
   - Else **synthesize** a feature branch: `autodev/<run-slug>-feature` cut off the default branch. Push it. Record the synthesis in PROGRESS.md. Do NOT fall back to a protected branch — never PR sub-branches direct to main/master/m2021/etc unless the user explicitly opted in
   - Never burn the one-clarification cap on confirming a protected-branch fallback — the synthetic feature branch is always the right answer when the user didn't ask for a protected merge
5. **Detect out-of-scope signals** in each item (backlog mode; trivially N/A in spec/plan modes):
   - "non-goal", "deferred", "4+ weeks", "needs SME", "needs credentials", "needs analytics" → OUT
   - Anything you literally cannot do without human input → OUT
6. **Ask for clarification AT MOST ONCE.** Use the runtime's structured input mechanism when available, otherwise ask directly. Bundle mode, base-branch, and scope questions. After this point, make judgment calls and document them.
7. **Compute the run dir** (see [decompose.md](decompose.md) → "Naming the run dir"). Create it. Write `.autodev-current` at the repo root containing the run dir path on a single line. If `.gitignore` exists and doesn't already ignore `.autodev-current`, append it.
8. **Hand off to the per-mode entry doc.** After mode + project type are locked, read the corresponding mode-entry doc next:
   - plan mode → [mode-plan.md](mode-plan.md)
   - spec mode → [mode-spec.md](mode-spec.md)
   - backlog mode → [mode-backlog.md](mode-backlog.md)

   The mode-entry doc defines the operating contract for the rest of the run (which authoring phases dispatch, where the post-ship gate runs, how the exit contract checks fire).

## Mode detection

Classify the input as **backlog**, **spec**, or **plan** by scoring three signal sets:

| Mode | Strong signals (any 2+ → high confidence) |
|------|------------------------------------------|
| **plan** | numbered or ordered steps; explicit file paths (e.g. `src/foo/bar.ts`); fenced code blocks containing shell commands; `Run:` / `Expected:` markers; `Step N` headings; verification points; references to specific test files to create |
| **backlog** | ≥2 top-level items each with its own title/goal; explicit `Items` / `Tasks` / `Backlog` / `TODO` heading; numbered *features* (not steps); per-item priority or scope tags |
| **spec** | single feature scope; sections like `Goal`, `Acceptance criteria`, `Non-goals`, `Constraints`, `Requirements`; user-facing language rather than code |

**Tie-breaking rules:**

- If both **plan** and **spec** signals fire → **plan wins** (file paths + commands mean the user already did the planning work).
- If both **backlog** and **spec** signals fire → **backlog wins** (multiple distinct items > single spec).
- If no clear signal → default to **spec** (safest — runs writing-plans + impl; no work is skipped that shouldn't be).
- If the input is a chat description with no file → default to **spec**.

**Backlog mode does NOT mean "skip brainstorming"** even if each item in the backlog already has spec-shaped bullets (goals, acceptance criteria, constraints). A pre-decomposed backlog captured backlog-level intent — which items, in what order — not item-level intent. The per-item brainstorming subagent still runs (see [spec.md](spec.md) → "Prescriptive backlogs do NOT justify skipping"). The only mode that skips brainstorming is **spec** mode with N=1.

**Confidence handling** (preserves the one-clarification cap):

- High confidence → state inference in one line, e.g. "Detected: **plan** mode — input has 12 numbered steps with file paths. Skipping brainstorming and writing-plans." — and proceed.
- Low / ambiguous (only one signal, or mixed after tie-breaking) → fold mode into the single clarification alongside branch/scope questions. Don't burn the cap on mode alone unless that's the only ambiguity.

## Project-type detection

Classify the project as **web** or **non-web**. This drives the post-ship XOR (`qa` for web vs `verify` for non-web — see [qa.md](qa.md), [verify.md](verify.md)). See plan decision #10 in [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md).

**Web signals (any one → web):**

- `package.json` with a `dev`, `start`, `serve`, or `web` script
- Browser/UI framework dependencies: `react`, `vue`, `svelte`, `solid`, `next`, `nuxt`, `vite`, `astro`, `remix`, `gatsby`, `angular`
- `index.html` at repo root or under `public/`, `web/`, `app/`
- HTTP server framework with a frontend: `express` + `views/`, `fastify` + `views/`, etc.

**Non-web signals (default — used if no web signal fires):**

- CLI / library / pure server / data tool — no browser surface.

**Recording the classification:** write a single line to MASTER-PLAN.md (or note in the synthesized PROGRESS-equivalent for spec/plan mode) of the form:

```
Project type: web    # or non-web
```

**Once at intake; never re-detected mid-run.** If the user disputes, treat it as a new run.

## Why these rules

- One clarification cap is a hard rule: more interruptions defeat the autonomous contract
- Mode misclassification is the costliest mistake — running `writing-plans` over an input that's already a plan wastes time and produces a worse plan than the user wrote; skipping `brainstorming` over an input that's actually goals-only loses the requirements-gathering pass. Inferring out loud lets the user veto silently in their next message.
- Branch detection failure modes are common (user assumed a branch, you assumed main). The synthetic feature branch is the safe default — it never requires confirmation and never accidentally lands work on a protected branch. The user can always rename or PR it later
- The `.autodev-current` pointer is what lets a fresh session resume (see [resumability.md](resumability.md))
- Project-type detection is a one-time intake decision. Re-detecting mid-run would flip qa↔verify and invalidate items that already passed their post-ship verifier. If the project genuinely is both (a CLI tool with a web admin), pick the surface the user is currently changing; the other surface's verifier becomes an explicit follow-up. (See plan decision #10 in [../docs/PLAN-mode-completion.md](../docs/PLAN-mode-completion.md).)
