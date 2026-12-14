# Database Migrations

Catatouille tracks the SQLite schema version using SQLite's built-in `PRAGMA user_version` integer in `server/src/migrations.ts`.

## How startup migrations work

1. `PantryStore` runs `runMigrations(database)` before serving requests or seeding default rows.
2. If `PRAGMA user_version` is greater than the highest migration version in `defaultMigrations`, startup fails fast with an error asking the operator to upgrade Catatouille.
3. Any migration with `version > currentVersion` runs in ascending order inside its own `BEGIN IMMEDIATE ... COMMIT` transaction.
4. If a migration throws, SQLite rolls back both the schema changes and `PRAGMA user_version`.

## Adding a new migration

1. Append a new entry to `defaultMigrations` in `server/src/migrations.ts` with the next sequential integer `version` (`lastVersion + 1`) and a descriptive kebab-case `name`.
2. **Never edit or reorder migrations that have already shipped** — append a new migration instead.
3. Write idempotent SQL where practical (for example `CREATE TABLE IF NOT EXISTS` or `CREATE INDEX IF NOT EXISTS`) so pre-migration databases upgrade cleanly.
4. Add a test in `server/test/migrations.test.ts` verifying that existing rows survive the new migration.
