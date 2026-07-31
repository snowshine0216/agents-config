# REST API Inventory

Generate a complete REST API inventory grouped by module. Output one Markdown document listing every endpoint with its method, path, description, parameters, return structure, and visibility.

## Required Input

If the user has not stated where to write the output, ask. Default file name: `rest-api.md` in the project root.

## Discovery Sources by Project Type

### Java (Spring / Spring Boot)

Scan all controller classes:

- Files annotated with `@RestController` or `@Controller`
- Pick up class-level `@RequestMapping` for the path prefix
- Pick up method-level `@RequestMapping`, `@GetMapping`, `@PostMapping`, `@PutMapping`, `@DeleteMapping`, `@PatchMapping`

For each handler:

- HTTP method (from the mapping annotation)
- Full path (class prefix + method path, normalized)
- Parameters: `@PathVariable`, `@RequestParam`, `@RequestBody`, `@RequestHeader`, `@ModelAttribute`
- Return type — concrete class; expand generic wrappers such as `ResponseEntity<T>`, `Result<T>`, `ApiResponse<T>`
- One-line description from the leading Javadoc, `@Operation(summary=…)`, or `@ApiOperation(value=…)`; otherwise derive from the method name

### Python

- **FastAPI** — `@app.get/post/put/delete/patch` and `@router.*` on `APIRouter`; pick up `prefix=` on `include_router`. Path/query/body params from the function signature and Pydantic models. Return from the function annotation or `response_model=`.
- **Flask** — `@app.route(path, methods=[...])` and `@blueprint.route`. Description from the view's docstring.
- **Django** — walk `urls.py` `path(...)` / `re_path(...)` entries; for DRF `ViewSet` / `ModelViewSet`, expand the implicit CRUD actions per router registration. Return shape from the serializer class.

### TypeScript / JavaScript

- **Express** — `app.get/post/...`, `router.get/...`, prefixes from `app.use('/prefix', router)`. Path params from `req.params.*`, query from `req.query.*`, body from the request DTO or validator schema (Zod, class-validator).
- **NestJS** — `@Controller('/prefix')` + `@Get`/`@Post`/etc.; params from `@Param`/`@Query`/`@Body`/`@Headers`. Description from `@ApiOperation({ summary: … })` or leading JSDoc.
- **Hono / Fastify** — `app.get/post/...`; prefixes from `app.route(...)` / `app.register(...)`.
- **Next.js API routes** — `pages/api/**/*` (method via `req.method`) and `app/**/route.{ts,js}` (named `GET`/`POST`/etc. exports).

### Rust

- **axum** — `Router::new().route(path, get(handler))` and nested routers via `.nest("/prefix", child)`. Params via extractors: `Path<T>`, `Query<T>`, `Json<T>`, `Headers`, `State<T>`.
- **actix-web** — `web::resource(path).route(web::get().to(handler))`, `App::new().service(handler)`, and `#[get("/path")]` / `#[post("/path")]` macros.
- **rocket** — `#[get("/path")]`, `#[post("/path", data = "<body>")]`, etc.

Description from leading `///` doc comments. Return type: expand `Result<T, E>` into `{ Ok: T, Err: E }` and describe both shapes.

### Go

- **net/http** — `http.HandleFunc(path, handler)`; method via `r.Method` branching.
- **gin** — `router.GET/POST/...`, groups via `g := router.Group("/prefix")`.
- **echo** — `e.GET/POST/...`, groups via `e.Group("/prefix")`.
- **chi** — `r.Get/Post/...`, subrouters via `r.Route("/prefix", func(r chi.Router) { ... })`.
- **gorilla/mux** — `r.HandleFunc(path, handler).Methods("GET", "POST")`, subrouters via `r.PathPrefix(...).Subrouter()`.

Parameters: path-string placeholders, `r.URL.Query()`, body via `json.NewDecoder(r.Body).Decode(&dto)`. Return shape from the struct passed to `json.NewEncoder(w).Encode(...)`.

## What to Extract per Endpoint

- **method** — `GET`, `POST`, `PUT`, `DELETE`, `PATCH`, etc.
- **path** — full path including any router prefix
- **description** — one sentence; from doc comment, OpenAPI annotation, or derived from the handler name
- **parameters** — concrete list:
  - path: `userId: long`
  - query: `page: int = 1`, `size: int = 20`
  - body: `CreateUserDTO { name: string, email: string }`
  - header: `Authorization: Bearer …` when explicitly required
- **return** — concrete structure, not just the type name. Expand wrapper types and list the fields the caller sees. Example:
  - `Result<UserVO>` → `{ code: int, message: string, data: { id: long, name: string, createdAt: string } }`
- **visibility** — `external` (default) or `internal`

If the project has a global response wrapper (e.g., `Result<T>`, `ApiResponse<T>`, `R<T>`), discover the wrapper definition once and expand it consistently across every endpoint.

## Visibility Rules

- **Default: `external`.**
- Mark **`internal`** only with concrete evidence, such as:
  - Path under `/internal/`, `/admin/internal/`, or a similar internal-only prefix
  - Class or method annotated with a project-specific `@InternalApi`, `@Internal`, `@InternalEndpoint`, or equivalent
  - Doc comment that explicitly says "internal", "service-to-service only", or "not exposed externally"
  - Security configuration that restricts the path to mTLS / service-mesh callers
  - Handler mounted under an internal-only router group or guarded by an internal-only middleware/extractor

## Grouping

Group endpoints by module:

- **Java** multi-module: Maven/Gradle module name (`user-service`, `order-service`). Single-module: top-level package after the base package (`com.acme.user` → group `user`).
- **Python**: top-level package or app directory (`apps/user/`, `services/order/`).
- **TypeScript** monorepo: workspace package name. Single repo: top-level feature folder (`src/modules/user/`).
- **Rust**: crate name in a workspace; otherwise top-level module.
- **Go**: package name of the handler file.

Within a module, sort endpoints by path, then by method.

## Output Format

Write one Markdown file. Suggested structure:

```markdown
# REST API Inventory — <Project Name>

Generated: <date>
Total endpoints: <count> (external: <n>, internal: <m>)

## Response Wrapper

`Result<T>` is the global response wrapper:

    {
      "code": int,        // 0 = success, non-zero = error code
      "message": string,  // human-readable message
      "data": T           // payload; null on error
    }

## Module: user

### `GET /api/users/{id}` — `external`

Get a user by ID.

**Parameters**

- path: `id: long` — user ID

**Returns**

`Result<UserVO>` →

    {
      "code": int,
      "message": string,
      "data": {
        "id": long,
        "name": string,
        "email": string,
        "createdAt": string  // ISO-8601
      }
    }

### `POST /internal/users/sync` — `internal`

Sync a user from the upstream identity service.
…
```

## Before Finalizing

- Verify every endpoint is backed by a real handler in source; do not invent paths.
- Verify every return shape matches the real return type or the global wrapper definition.
- Verify the global wrapper (if any) is defined once and not re-described per endpoint.
- Verify visibility marks: default is `external`; mark `internal` only with concrete evidence.
- Verify grouping is consistent with the project's actual module structure.
- Verify the output file is in English even when source comments are not.
