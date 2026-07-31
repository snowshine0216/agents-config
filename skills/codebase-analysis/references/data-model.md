# Data Model Description

Produce a textual description of the project's core data model plus an ER diagram of the key relationships. Two output artifacts: a Markdown analysis (`.md`) and a self-contained HTML page with the ER diagram embedded (`.html`). Do not emit a standalone `.svg` file — the HTML wrapper from the `architecture-diagram` skill is required.

## Required Input

If the user has not stated where to write the output, ask. Defaults:

- Markdown analysis: `data-model.md` in the project root
- ER diagram: `data-model.html` in the project root (self-contained HTML page with the ER diagram embedded as SVG)

## Discovery Sources by Project Type

Always combine **entity classes**, **DTOs**, and **SQL schema** to triangulate the real model. When sources disagree, prefer the SQL / migration as the runtime truth and note the discrepancy.

### Java

- JPA / Hibernate `@Entity` classes
- MyBatis mapper XML files and their bound result-map types
- DTO / VO / BO classes (often under `dto/`, `vo/`, `model/`)
- SQL: `schema.sql`, `data.sql`, Flyway migrations under `db/migration/`, Liquibase changelogs under `db/changelog/`

### Python

- SQLAlchemy declarative models (subclasses of `Base` / `db.Model`)
- Django models (`models.Model`)
- Pydantic schemas (request/response DTOs)
- Alembic migrations under `alembic/versions/`
- Django migrations under each app's `migrations/`
- Raw SQL under `db/` or `sql/`

### TypeScript

- TypeORM `@Entity` classes
- Prisma `schema.prisma`
- Sequelize model definitions
- Drizzle schemas under `db/schema/`
- DTOs: `class` (NestJS) or `interface` / `type` declarations
- Migration files: TypeORM `migrations/`, Prisma `prisma/migrations/`, Drizzle `drizzle/`

### Rust

- Diesel models + `schema.rs` (authoritative table layout)
- SeaORM entity files under `entity/`
- sqlx `query_as!` queries and the bound struct
- Migrations under `migrations/`

### Go

- GORM struct definitions (tagged with `gorm:"…"`)
- ent schemas under `ent/schema/`
- sqlc-generated structs and the SQL that produced them
- Raw SQL migrations (golang-migrate, goose, atlas)

### General

If the language is not covered above, look for directories named `entity`, `entities`, `model`, `models`, `schema`, `db`, `database`, `migrations`, `migration`, or `sql`, plus any single authoritative schema file (`schema.prisma`, `schema.rs`).

## SQL Schema (Authoritative Source)

Treat SQL as the runtime truth. When entity classes, DTOs, or ORM annotations disagree with the SQL, the SQL wins, and the discrepancy is recorded in the Markdown output.

### What to Read

- **DDL files**: `schema.sql`, `init.sql`, `create_tables.sql`, or any explicit `CREATE TABLE` script.
- **Migration history**: read every migration in chronological order; the final state — not the first migration — is the current schema. Squashed initial migrations are the most authoritative starting point.
- **Database catalog dumps**: `pg_dump --schema-only`, `mysqldump --no-data`, etc. — use when present; they are the most reliable.
- **Seed data files**: not part of the model itself, but rows in a status/type reference table reveal enum values that the schema only types as `VARCHAR`.

Common migration tools by ecosystem:

- Java: Flyway (`db/migration/V*__*.sql`), Liquibase (`db/changelog/*.{xml,yaml}`)
- Python: Alembic (`alembic/versions/*.py`), Django (`<app>/migrations/*.py`)
- TypeScript: TypeORM (`migrations/*.ts`), Prisma (`prisma/migrations/*/migration.sql`), Drizzle (`drizzle/*.sql`), Knex (`migrations/*.{js,ts}`)
- Rust: Diesel (`migrations/*/up.sql`), sqlx (`migrations/*.sql`), sea-orm-cli (`migration/src/*.rs`)
- Go: golang-migrate (`migrations/*.up.sql`), goose (`migrations/*.sql`), atlas (`migrations/*.sql`)

### Extract from Every `CREATE TABLE` / `ALTER TABLE`

- **Table name** and **schema** (e.g. `public.users`, `agentscope.session`, `billing.invoices`). Capture the schema as the grouping key when more than one is present.
- **Columns**: name, declared type, `NOT NULL`, `DEFAULT`, `GENERATED` / computed columns.
- **Primary key**: single-column (`PRIMARY KEY`) or composite (`PRIMARY KEY (a, b)`). Mark composite PKs explicitly in the field table.
- **Foreign keys**: from `REFERENCES other_table(other_col)` or `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY`. Record `ON DELETE` and `ON UPDATE` actions when present (`CASCADE`, `SET NULL`, `RESTRICT`, `NO ACTION`); cascade behavior is part of the data contract.
- **Unique constraints**: `UNIQUE (col)` or composite `UNIQUE (col1, col2)`. Record composite uniques as notable constraints, not just per-column markers.
- **Check constraints**: `CHECK (status IN ('active', 'disabled'))` reveal enum-like fields even when the column type is `VARCHAR`. Record both the type and the allowed values.
- **Indexes**: ordinary indexes can be skipped, but record indexes that imply a contract — partial (`WHERE …`), expression, or covering indexes — under "notable constraints".

### Enums in SQL

Enums appear in different forms depending on the database:

- **PostgreSQL**: `CREATE TYPE … AS ENUM (...)` — pull every value, in order; enum value order is significant for ordering queries.
- **MySQL**: `ENUM('a', 'b', 'c')` directly on the column definition.
- **SQLite / cross-DB**: `VARCHAR` plus `CHECK (col IN (...))`. The check constraint is the source of truth for valid values.
- **Application-level**: `VARCHAR` plus an ORM-side enum class. List the language-side enum values and verify they match the SQL check constraint; if they disagree, record both and flag the mismatch.

List every valid enum value in the Markdown's Enums section. Preserve the exact string used by the database, not the language-level constant name.

### Foreign-Key Cardinality from SQL

- A non-nullable `FK -> X` column → `N:1` required (or `1:1` required when the FK is also `UNIQUE`).
- A nullable `FK -> X` column → `N:1` optional (or `1:1` optional when `UNIQUE`).
- A pure many-to-many bridge table — two FK columns whose pair forms the composite PK, no other meaningful columns — represents an `N:N` relationship. Hide the bridge from the ER diagram and draw a single `N:N` edge between the two endpoints.
- A bridge table that carries its own columns (e.g. `created_at`, `role`, `quantity`) is a real entity. Keep it as a node and draw two `N:1` edges into it.

### Schema-Level Grouping from SQL

When SQL defines multiple schemas (PostgreSQL) or multiple databases (MySQL), use them as the visual grouping in the ER diagram per the "Visual Grouping by Schema or Module" rules below. Capture each table's schema during discovery so the grouping is automatic and consistent across the Markdown and the HTML diagram.

### When SQL and ORM Disagree

Common discrepancies and how to resolve them:

- ORM annotation says `nullable = true` but the column is declared `NOT NULL` → trust the SQL; the ORM is stale.
- ORM defines an enum class with 5 values but the `CHECK` constraint allows only 4 → list both, mark the extra ORM value as "not allowed by DB".
- ORM declares a `@OneToOne` but the FK column has no `UNIQUE` constraint → it is actually `N:1`. Record the ORM intent and the SQL truth.
- An entity class exists but no table maps to it → flag as "ORM-only / virtual entity".
- A table exists but no entity class maps to it → still include the table; many projects access certain tables via raw SQL.

## What to Extract per Model

For every model:

- **name** — table or class name
- **fields** — list with:
  - field name
  - type (DB type if SQL-sourced; language type if class-sourced)
  - one-sentence description (from comments, column descriptions, or derived from the name)
  - markers: `PK` for primary key, `FK -> OtherTable.field` for foreign key, `UNIQUE`, `NOT NULL` when notable
- **enum values** — when a field is an enum, list every valid value
- **notable constraints** — composite uniques, check constraints, defaults that affect behavior

## Identify Core Models

A model is core when any of the following is true:

- It is referenced (as an FK target) by many other tables
- It represents a primary business entity (User, Order, Product, Tenant, Project, etc.)
- It anchors a major aggregate (root of a DDD aggregate, or the parent of several owned tables)

Exclude from the ER diagram unless they carry data of their own:

- Pure many-to-many junction tables with only two FK columns
- Audit / log / history tables that mirror another table
- Internal infrastructure tables (sessions, job queue, migration history)

In the Markdown, list excluded tables under a "Supporting Models" section with a one-line reason for exclusion.

## Relationships

Build the relationship list from:

- SQL foreign-key declarations
- JPA: `@OneToOne`, `@OneToMany`, `@ManyToOne`, `@ManyToMany`, `@JoinColumn`
- Django: `ForeignKey`, `OneToOneField`, `ManyToManyField`
- SQLAlchemy: `relationship(...)` + `ForeignKey(...)`
- TypeORM: `@OneToMany`, `@ManyToOne`, `@JoinColumn`, `@JoinTable`
- Prisma: `@relation(...)` blocks
- GORM: `gorm:"foreignKey:…"` tags
- sqlx / Diesel: reconstruct from migration FK definitions

For each relationship, capture: source table.field, target table.field, cardinality (`1:1`, `1:N`, `N:1`, `N:N`), optional/required (nullable FK = optional).

## Output 1 — Markdown Analysis

File: `data-model.md`. Suggested structure:

```markdown
# Data Model — <Project Name>

Generated: <date>
Total models: <count> (core: <n>, supporting: <m>)

## Core Models

### `users`

User account. Owner of orders, sessions, and audit events.

| Field      | Type         | Markers          | Description                            |
| ---------- | ------------ | ---------------- | -------------------------------------- |
| id         | BIGINT       | PK               | Surrogate ID                           |
| email      | VARCHAR(255) | UNIQUE, NOT NULL | Login email                            |
| status     | ENUM         | NOT NULL         | One of `active`, `disabled`, `pending` |
| tenant_id  | BIGINT       | FK -> tenants.id | Owning tenant                          |
| created_at | TIMESTAMP    | NOT NULL         | Row creation time                      |

### `orders`
…

## Supporting Models

### `user_sessions`

Active web sessions. Excluded from the ER diagram (operational table).
…

## Enums

### `user_status`

- `active` — user can sign in
- `disabled` — administratively suspended
- `pending` — awaiting email verification

## Relationships (Summary)

- `users.tenant_id` → `tenants.id` (N:1, required)
- `orders.user_id` → `users.id` (N:1, required)
- `order_items.order_id` → `orders.id` (N:1, required)
…

## ER Diagram

See `data-model.html`.
```

## Output 2 — ER Diagram

File: `data-model.html` — a self-contained HTML page with the ER diagram embedded as SVG. Render via the `architecture-diagram` skill, which produces dark-themed HTML+SVG output. Do not emit a standalone `.svg`; the HTML wrapper is required so the file opens directly in a browser without external assets.

Requirements:

- Show every core model as a table node with field names, types, and PK/FK markers.
- Show every relationship between core models with the correct cardinality, labeled on the arrow.
- Omit non-core models from the diagram (they remain in the Markdown).
- Include a small legend explaining PK/FK markers, line styles, and cardinality notation.
- Top-to-bottom or left-to-right is fine; pick whichever keeps lines from crossing.

### Visual Grouping by Schema or Module

If the codebase has more than one SQL schema, database, bounded context, or clearly separated module, you MUST group tables visually:

- Draw one labeled dashed-border container per schema/module (e.g. `schema: agentscope`, `schema: admin`, `module: billing`).
- Place each table inside its owning container; cross-group relationships cross the boundary explicitly.
- Use a neutral container border (slate / dim) so it does not compete with the colored domain tables inside.
- If a single schema has clear sub-domains (e.g. "Identity", "Knowledge", "Evaluation"), keep them as colored table fills inside the schema container rather than as additional containers — one level of grouping is enough.

When the codebase has only a single schema/database and no clear module split, you may skip the outer containers.

### Cardinality Labels (Required)

Every relationship arrow MUST carry an explicit cardinality label:

- `1:N` — one parent to many children (most common)
- `N:1` — many children to one parent
- `1:1` — one-to-one
- `N:N` — many-to-many (only when the bridge table is itself a node)

Render each label as small text on top of a tiny opaque background plate (e.g. 24×14 rounded rect filled with the canvas background color) at the midpoint of the arrow, so the label stays legible against grid lines and other arrows.

Pick one direction convention and apply it consistently. Recommended convention: arrows point **from parent (the "1" side) toward child (the "N" side)**, so most labels read `1:N`. The arrowhead lands on the FK-holding table.

Distinguish line styles by constraint strength:

- Declared SQL foreign keys → solid line, accent color.
- Logical foreign keys (joined by business id in code, no DB constraint) → dashed line, neutral color.

For optional (nullable) FKs, you may append a `?` to the label (e.g. `1:N?`) or describe the optionality in the legend.

### Avoiding Arrow Clutter for Central Hubs

If a single table (typically a tenant / workspace / user table) is referenced as a FK by most other tables, drawing every arrow makes the diagram unreadable. Instead:

- Draw arrows only for the **direct** hierarchy edges (e.g. `account → workspace`, plus each sub-domain root).
- For every other table that carries the hub's FK, place a small badge inside the table header (e.g. `ws`) indicating that the table is scoped by the hub.
- Document the convention in the legend so readers understand the badge.

### Field Markers — Use Color or Icons

To make markers scannable, distinguish them visually from regular field names:

- `PK` — gold/amber color (or 🔑 icon).
- `FK` — violet/accent color (or 🔗 icon).
- `UQ` — slate color (or ★ icon).

Use a consistent column layout inside each table card: marker on the left, field name in the middle, type right-aligned.

## Before Finalizing

- Verify every model in the Markdown maps to a real entity class, SQL table, or migration.
- Verify every PK, FK, enum value, and constraint is backed by source — no invented columns.
- Verify the ER diagram contains only core models and that every relationship in the diagram appears in the relationship summary.
- Verify each schema or module appears as a labeled visual group when the codebase has more than one schema/module.
- Verify every relationship arrow carries a cardinality label (`1:N`, `N:1`, `1:1`, or `N:N`) and that the line style matches the constraint strength (solid for declared FK, dashed for logical FK).
- Verify the legend documents PK/FK markers, line styles, cardinality notation, and any badges used for hub scoping.
- Verify the Markdown lists every non-core model that was excluded, with a one-line reason.
- Verify enums list every valid value found in the source.
- Verify all output is in English.
