# External Dependency Diagram

Use the `architecture-diagram` skill to render an external dependency diagram grounded in real build, configuration, and documentation evidence.

## Discovery Sources by Project Type

### Java

Before drawing a Java external dependency diagram, inspect:

- `pom.xml`
- relevant child `pom.xml` files when the requested scope is narrower than the whole repository
- `application.yml` or `application.yaml`
- `README.md`

Then classify the discovered dependencies into:

- **Key Java Dependencies**
- **Key Middleware**
- **Key External APIs**

### Python

Before drawing a Python external dependency diagram, inspect:

- `pyproject.toml`
- `requirements.txt` and lockfiles when present
- runtime config such as `.env.example`, YAML, or TOML config files
- `README.md`

Then classify the discovered dependencies into:

- **Key Python Dependencies**
- **Key Middleware**
- **Key External APIs**

### Go

Before drawing a Go external dependency diagram, inspect:

- `go.mod`
- runtime config files such as YAML, TOML, or environment examples
- deployment manifests when they reveal infrastructure
- `README.md`

Then classify the discovered dependencies into:

- **Key Go Dependencies**
- **Key Middleware**
- **Key External APIs**

### TypeScript

Before drawing a TypeScript external dependency diagram, inspect:

- `package.json`
- workspace manifests and lockfiles when relevant
- runtime config such as `.env.example`, YAML, or JSON config files
- `README.md`

Then classify the discovered dependencies into:

- **Key TypeScript Dependencies**
- **Key Middleware**
- **Key External APIs**

### Other Stacks

Inspect the primary build manifest, runtime config, deployment manifests when they reveal infrastructure, and the most relevant README/docs. Label the first group with the project language or ecosystem name when that is clear.

## Grouping Rules

Every external dependency diagram must contain exactly these three categories:

1. **Key Language Dependencies** — architecturally meaningful frameworks, SDKs, or libraries declared by the project build system
2. **Key Middleware** — infrastructure services such as registries, databases, caches, message brokers, search engines, or observability backends
3. **Key External APIs** — remote SaaS, vendor, model-provider, or partner APIs called over the network

Use the language-specific label for the first group whenever possible:

- Java → **Key Java Dependencies**
- Python → **Key Python Dependencies**
- Go → **Key Go Dependencies**
- TypeScript → **Key TypeScript Dependencies**

Do not turn the first group into an exhaustive dependency inventory. Prefer the dependencies that explain how the system is built or what capabilities it relies on.

## Classification Rules

- Put build-time/runtime libraries in the language dependency group.
- Put operator-managed services and deployable infrastructure in the middleware group.
- Put remote provider APIs and third-party network services in the external API group.
- Keep APIs separate from middleware even when both appear in the same config file.
- Render only dependencies supported by inspected evidence.
- If an item is ambiguous or weakly evidenced, omit it or annotate the uncertainty instead of guessing.

## Visual Encoding

- Keep the dominant story top-to-bottom: project or service source node first, then the three dependency groups below it.
- Use a distinct color family for each group:
  - language dependencies: emerald / green
  - middleware: orange / amber
  - external APIs: cyan / blue
- Use solid arrows from the project node to each dependency group.
- Add a compact legend whenever colors or edge meanings need explanation.

## Before Finalizing

- Recheck that the required discovery files for the project language were actually inspected.
- Recheck that every visible dependency is supported by the inspected manifests, config, or docs.
- Recheck that all three groups are present and visually distinct.
- Recheck that middleware and remote APIs were not collapsed into the same category.
- Recheck that the first group uses the correct language-specific label when the project language is known.
