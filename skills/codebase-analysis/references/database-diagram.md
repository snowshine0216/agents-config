# Database Diagram

Use the `architecture-diagram` skill to render an ER diagram from real schema evidence.

## Discovery

Scrutinize the project for actual schema sources before drawing:

- SQL files
- database or table creation scripts
- migration files
- relevant resource files that define or seed schema structure

Prefer the most authoritative schema source when several disagree, and note ambiguity instead of guessing.

## Diagram Requirements

- Generate an ER diagram from the discovered schema.
- Show each table clearly.
- Mark primary keys clearly on their owning tables.
- Mark foreign keys clearly on the referencing tables.
- Show the relationships between tables explicitly, with the primary-key to foreign-key linkage visible.
- Do not invent tables or relationships that are not supported by the inspected schema sources.

## Before Finalizing

- Recheck table names against the schema sources.
- Recheck every primary key and foreign key against the source definition.
- Recheck that every rendered relationship is backed by an actual schema constraint or explicit migration definition.
