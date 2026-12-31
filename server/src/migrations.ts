import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

export type Migration = {
  version: number
  name: string
  up: (database: DatabaseSync) => void
}

export const defaultMigrations: readonly Migration[] = [
  {
    version: 1,
    name: 'create-initial-schema',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS pantry_items (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          amount TEXT NOT NULL,
          category TEXT NOT NULL,
          use_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (use_by IS NULL OR length(use_by) = 10)
        )
      `)
      database.exec(`
        CREATE TABLE IF NOT EXISTS kitchen_equipment (
          name TEXT PRIMARY KEY NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1))
        )
      `)
    },
  },
  {
    version: 2,
    name: 'add-pantry-use-by-index',
    up: (database) => {
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_pantry_items_use_by
        ON pantry_items (use_by)
      `)
    },
  },
  // Versions 3 to 5 also run on databases that got these tables before migrations existed.
  {
    version: 3,
    name: 'add-pantry-history',
    up: (database) => {
      // Keyed by the original item id, so one item can never have two outcomes.
      database.exec(`
        CREATE TABLE IF NOT EXISTS pantry_history (
          item_id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          amount TEXT NOT NULL,
          category TEXT NOT NULL,
          use_by TEXT,
          outcome TEXT NOT NULL CHECK (outcome IN ('consumed', 'discarded')),
          recorded_at TEXT NOT NULL
        )
      `)
    },
  },
  {
    version: 4,
    name: 'add-reminder-settings',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS reminder_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          lead_days INTEGER NOT NULL CHECK (lead_days >= 0)
        )
      `)
    },
  },
  {
    version: 5,
    name: 'add-shopping-list',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS shopping_items (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          unit TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity > 0),
          purchased INTEGER NOT NULL DEFAULT 0 CHECK (purchased IN (0, 1)),
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS shopping_item_recipes (
          item_id TEXT NOT NULL REFERENCES shopping_items (id) ON DELETE CASCADE,
          recipe_id TEXT NOT NULL,
          recipe_name TEXT NOT NULL,
          PRIMARY KEY (item_id, recipe_id)
        );
      `)
    },
  },
  {
    version: 6,
    name: 'add-favorite-recipes',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS favorite_recipes (
          recipe_id TEXT PRIMARY KEY NOT NULL,
          saved_at TEXT NOT NULL
        )
      `)
    },
  },
  {
    version: 7,
    name: 'add-accounts-and-households',
    up: (database) => {
      // Everything saved so far goes to one household, which the first account takes over.
      const householdId = randomUUID()
      database.exec(`
        CREATE TABLE households (
          id TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE accounts (
          id TEXT PRIMARY KEY NOT NULL,
          household_id TEXT NOT NULL REFERENCES households (id),
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY NOT NULL,
          account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
          expires_at TEXT NOT NULL
        );
      `)
      database
        .prepare('INSERT INTO households (id, created_at) VALUES (?, ?)')
        .run(householdId, new Date().toISOString())

      // SQLite cannot add a required reference to an existing table. A row without a
      // household would match no query, so it would be hidden rather than shared.
      for (const table of ['pantry_items', 'pantry_history', 'shopping_items']) {
        database.exec(`ALTER TABLE ${table} ADD COLUMN household_id TEXT REFERENCES households (id)`)
        database.prepare(`UPDATE ${table} SET household_id = ?`).run(householdId)
        database.exec(`CREATE INDEX idx_${table}_household ON ${table} (household_id)`)
      }

      // The key of these tables changes, so they are rebuilt. No other table refers to them.
      database.exec(`
        CREATE TABLE household_equipment (
          household_id TEXT NOT NULL REFERENCES households (id),
          name TEXT NOT NULL,
          PRIMARY KEY (household_id, name)
        );
        CREATE TABLE household_reminders (
          household_id TEXT PRIMARY KEY NOT NULL REFERENCES households (id),
          lead_days INTEGER NOT NULL CHECK (lead_days >= 0)
        );
        CREATE TABLE household_favorites (
          household_id TEXT NOT NULL REFERENCES households (id),
          recipe_id TEXT NOT NULL,
          saved_at TEXT NOT NULL,
          PRIMARY KEY (household_id, recipe_id)
        );
      `)
      database
        .prepare('INSERT INTO household_equipment SELECT ?, name FROM kitchen_equipment WHERE enabled = 1')
        .run(householdId)
      database
        .prepare('INSERT INTO household_reminders SELECT ?, lead_days FROM reminder_settings')
        .run(householdId)
      database
        .prepare('INSERT INTO household_favorites SELECT ?, recipe_id, saved_at FROM favorite_recipes')
        .run(householdId)
      database.exec('DROP TABLE kitchen_equipment; DROP TABLE reminder_settings; DROP TABLE favorite_recipes')
    },
  },
]

export function getSchemaVersion(database: DatabaseSync): number {
  const row = database.prepare('PRAGMA user_version').get() as { user_version?: unknown } | undefined
  if (!row || typeof row.user_version !== 'number' || !Number.isInteger(row.user_version)) {
    throw new Error('Unable to read SQLite PRAGMA user_version')
  }
  return row.user_version
}

function validateMigrations(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    const expectedVersion = index + 1
    if (migration.version !== expectedVersion) {
      throw new Error(
        `Invalid migration sequence: expected version ${expectedVersion}, got ${migration.version} (${migration.name})`,
      )
    }
  })
}

/**
 * Applies pending schema migrations in order inside individual transactions
 * using SQLite PRAGMA user_version.
 */
export function runMigrations(
  database: DatabaseSync,
  migrations: readonly Migration[] = defaultMigrations,
): number {
  validateMigrations(migrations)

  const currentVersion = getSchemaVersion(database)
  const latestVersion = migrations.length === 0 ? 0 : migrations[migrations.length - 1].version

  if (currentVersion > latestVersion) {
    throw new Error(
      `Database schema version ${currentVersion} is newer than supported version ${latestVersion}. Upgrade Catatouille before opening this database.`,
    )
  }

  for (const migration of migrations) {
    if (migration.version <= currentVersion) continue

    database.exec('BEGIN IMMEDIATE')
    try {
      migration.up(database)
      database.exec(`PRAGMA user_version = ${migration.version}`)
      database.exec('COMMIT')
    } catch (error: unknown) {
      database.exec('ROLLBACK')
      const detail = error instanceof Error ? error.message : String(error)
      throw new Error(`Failed to apply migration v${migration.version} (${migration.name}): ${detail}`, {
        cause: error,
      })
    }
  }

  return latestVersion
}
