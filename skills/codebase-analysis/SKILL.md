---
name: codebase-analysis
description: Use when the user asks to analyze a codebase — generate a REST API inventory grouped by module, describe the core data model with an ER diagram, or draw a technical diagram (architecture, module dependency, external dependency, sequence, or database). Detects the project language (Java, Python, TypeScript, Rust, Go) and inspects controllers, entities, DTOs, and SQL.
---

# Codebase Analysis

Route codebase-analysis requests to the matching output-specific reference.

## Output Language

All input prompts and all output files MUST be in English, regardless of the language the user writes in. Translate non-English source content into English before writing it to any output file.

## Choose the Output Type

Supported types:

1. architecture diagram
2. module dependency diagram
3. external dependency diagram (`external deps`, `external-deps`, `draw external-deps`)
4. sequence diagram
5. database diagram
6. REST API inventory (`api list`, `endpoint list`, `api inventory`)
7. data model description (`data model`, `entity description`, `ER doc`)

If the user does not clearly request one supported type, ask them to choose one before proceeding. Do not infer a default.

## Architecture Profile Selection

For architecture diagrams, resolve the fidelity profile before drawing:

1. `Product` — concise stakeholder/service view
2. `Hybrid` — concrete modules plus key stack details
3. `Technical` — richest engineering view

If the user clearly implies one profile, use it:

- `high-level`, `product`, `stakeholder`, or `service architecture` → `Product`
- `hybrid`, `balanced`, `repo overview`, or `onboarding` → `Hybrid`
- `technical`, `implementation`, `runtime`, `stack`, or explicit requests for language/framework/module detail → `Technical`

If the user simply asks for an "architecture diagram" without enough signal to choose, ask which profile they want before proceeding. Present `Hybrid` first as the usual balanced option, but do not silently default.

## Default Reading Direction

- Default directional diagrams to a top-to-bottom reading order.
- Put sources, parents, entrypoints, or earlier steps above their downstream dependencies, targets, or later steps.
- Keep arrows flowing downward unless the user explicitly requests another orientation.
- If a graph contains multiple relationship types, keep the dominant directional story top-to-bottom and use line style, color, labels, and legends to distinguish the secondary relationships.

## Visual Encoding Defaults

- Use position to show sequence or dependency depth.
- Use solid arrows for the primary directional relationship.
- Use dashed arrows for structural or contextual relationships such as containment, ownership, or parent/module links.
- Reserve red arrows or paths for exceptional states such as cycles, failures, or violations.
- Add one short responsibility label inside each node when it helps the user understand why the node exists.
- Add a compact legend whenever more than one line style or edge meaning appears.

## Load the Matching Reference

- Architecture diagram: read `references/architecture-diagram.md`
- Module dependency diagram: read `references/module-dependency.md`
- External dependency diagram: read `references/external-dependency.md`
- Sequence diagram: read `references/sequence-diagram.md`
- Database diagram: read `references/database-diagram.md`
- REST API inventory: read `references/rest-api-inventory.md`
- Data model description: read `references/data-model.md`

## Rendering

For diagram outputs (architecture, module dependency, external dependency, sequence, database, and the data model ER diagram), use the `architecture-diagram` skill, which renders dark-themed, self-contained HTML+SVG. The data model ER diagram is saved as `data-model.html` (a self-contained HTML page with the SVG embedded); do not emit a separate `.svg` for the data model. The other diagrams follow the file convention of their respective references.

Text outputs (REST API inventory; the textual portion of the data model description) are written directly to Markdown files — no diagram rendering for those parts.
