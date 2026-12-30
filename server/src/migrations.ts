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
