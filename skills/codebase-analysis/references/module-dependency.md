# Module Dependency Diagram

Use the `architecture-diagram` skill to render a module dependency diagram grounded in real project structure.

## Required Inputs

- If the project is Java and the user has not explicitly provided the relevant `pom.xml`, stop and ask them to provide it.
- For that Java case, also ask the user to confirm the intended scope before proceeding, such as the whole project, one module, or a bounded subgraph.

## Discovery

Inspect the project structure and dependency declarations needed to identify internal modules and their direct relationships.

## Diagram Requirements

- Show internal modules only.
- Exclude external libraries, frameworks, SDKs, and vendor packages.
- Draw dependency direction clearly from consumer to dependency.
- Highlight every circular dependency in red, including the affected edge or cycle path.
- Keep labels at the module level; do not expand into classes or functions unless the user explicitly asks.

## How to Picture Relationships

- Arrange the dependency story from top to bottom so upper modules depend on lower modules.
- When the chosen scope contains a parent or aggregator module, include it as a context node only when it helps orientation.
- If that context node is shown, draw dashed gray `parent / module` arrows from the parent to its child modules so they are not confused with compile dependencies.
- Draw actual `compile dependency` relationships as solid arrows from consumer to dependency.
- Reserve red arrows for `circular dependency` relationships only.
- Add one short subtitle per node when a module's role is known from the project evidence.
- When more than one edge meaning is present, include a compact legend and a visible cycle-status note inside the diagram.

## Before Finalizing

- Recheck that every rendered node is an internal module.
- Recheck that no external library slipped into the graph.
- Recheck that every discovered cycle is visibly marked in red.
