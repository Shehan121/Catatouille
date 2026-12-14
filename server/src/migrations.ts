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
