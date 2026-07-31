# Architecture Diagram

Use the `architecture-diagram` skill to create an architecture diagram whose detail level matches the user's requested fidelity profile.

## Resolve the Fidelity Profile First

Use one of these profiles:

1. `Product`
2. `Hybrid`
3. `Technical`

Choose a profile when the user clearly implies it:

- `high-level`, `product`, `stakeholder`, or `service architecture` → `Product`
- `hybrid`, `balanced`, `repo overview`, or `onboarding` → `Hybrid`
- `technical`, `implementation`, `runtime`, `stack`, or explicit requests for language/framework/module detail → `Technical`

If the user only asks for an "architecture diagram" and does not imply the desired level of fidelity, ask which profile they want before drawing. Present `Hybrid` first as the balanced option, but do not silently default.

## Architecture Inventory

Before drawing, inspect the project enough to build an internal architecture inventory. Capture these fields when available:

- layer or boundary
- concrete module/component name
- one-line purpose
- language/runtime
- framework
- artifact/module path
- ports
- protocols
- data stores
- middleware dependencies
- external integrations
- evidence source

Suggested discovery sources:

- For Java projects, inspect the root `pom.xml`, relevant child `pom.xml` files, `application.yml` / `application.yaml`, Docker or deployment files, and the most relevant README/docs.
- For Go projects, inspect `cmd/`, the first level of `internal/`, config files, deployment files, and the most relevant README/docs.
- For TypeScript projects, inspect the first level of `packages/`, relevant `package.json` files, config files, deployment files, and the most relevant README/docs.
- For other stacks, inspect the top-level application/service directories, build files, config files, deployment files, and the most relevant README/docs.

Use the inventory to decide what to render for the selected profile. Do not guess missing details; if an important fact is not discoverable, say so.

## Shared Grouping Defaults

Use these groups unless the project clearly needs a different small set:

- Frontend
- Backend
- Database
- Middleware
- Third-party

Always include when relevant:

- user-visible product capabilities
- backend business services
- important external actors and integrations
- major cross-boundary flows such as requests, prompt sync, telemetry, async jobs, and persistence

## Product Profile

Use for stakeholder-friendly or high-level service architecture views.

Goal:

- product-facing architecture, not codebase internals
- clear enough for product, engineering, and ops review

Show:

- service or capability name
- one-line responsibility
- major actors and flows

Exclude unless the user explicitly asks:

- frameworks
- programming languages
- ports
- package/module names
- class names
- deployment details
- vendor-specific implementation details

Keep the diagram concise and visually clean.

## Hybrid Profile

Use for balanced repo understanding, onboarding, or architecture reviews where concrete systems matter but every implementation detail does not.

Show:

- concrete module names
- one-line module purpose
- shared language/runtime/framework metadata at group level when useful
- architecturally meaningful middleware, databases, and external systems by their real names
- major protocols or interfaces when they explain the design

Prefer shared stack detail in group headers instead of repeating it in every node.

Hide unless the user explicitly asks:

- incidental library choices that do not affect the architecture
- exhaustive package/class inventories
- noisy deployment mechanics

## Technical Profile

Use when the user asks for implementation, engineering, runtime, or stack detail.

Show when discoverable:

- concrete module names
- module purpose
- programming language and runtime version
- framework and major libraries
- ports and protocols
- concrete middleware and database products
- important external integrations
- architecturally relevant implementation details

The diagram may be denser than the other profiles, but preserve meaning rather than silently abstracting away known facts.

## Rendering Guidance

- Put shared details such as `Java 17 · Spring Boot 3.x · port 8080` in group headers whenever that is clearer than repeating them in every node.
- Keep module-specific details inside the node body: concrete name, responsibility, and only the supporting technical lines justified by the chosen profile.
- Use side cards or a compact legend for overflow detail when a node would become unreadable.
- Keep the dominant flow top-to-bottom and label cross-boundary flows when the label explains the architecture.

## Final Validation

Before finalizing:

- compare the diagram against project docs and the architecture inventory
- verify that every visible component has a purpose
- verify that known languages/frameworks are preserved when required by the selected profile
- verify that concrete module names were not replaced by generic abstractions when the selected profile requires fidelity
- verify that real middleware, databases, and external systems were not accidentally collapsed away
- verify that omitted details were excluded intentionally by the selected profile rather than lost during summarization
- call out any important capability, actor, flow, or requested technical detail that is still missing
