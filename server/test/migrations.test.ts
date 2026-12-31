import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  defaultMigrations,
  getSchemaVersion,
  runMigrations,
  type Migration,
} from '../src/migrations.js'
import { KitchenDatabase } from '../src/kitchenDatabase.js'
import { openFirstHousehold } from './helpers.js'

test('migrations upgrade an original-schema database and preserve existing rows', () => {
  const database = new DatabaseSync(':memory:')
  try {
    // Simulate a database created before versioned migrations existed (user_version = 0).
    database.exec(`
      CREATE TABLE pantry_items (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        amount TEXT NOT NULL,
        category TEXT NOT NULL,
        use_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (use_by IS NULL OR length(use_by) = 10)
      );
      CREATE TABLE kitchen_equipment (
        name TEXT PRIMARY KEY NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1))
      );
    `)

    database.prepare(`
      INSERT INTO pantry_items (id, name, amount, category, use_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'legacy-item-1',
      'Whole milk',
      '1 liter',
      'Dairy',
      '2030-05-01',
      '2030-04-20T10:00:00.000Z',
      '2030-04-20T10:00:00.000Z',
    )
    database.prepare('INSERT INTO kitchen_equipment (name, enabled) VALUES (?, ?)').run('Oven', 1)

    assert.equal(getSchemaVersion(database), 0)

    const store = openFirstHousehold(database)
    assert.equal(getSchemaVersion(database), defaultMigrations.length)

    const items = store.list()
    assert.equal(items.length, 1)
    assert.equal(items[0].id, 'legacy-item-1')
    assert.equal(items[0].name, 'Whole milk')
    assert.equal(items[0].useBy, '2030-05-01')

    const oven = store.listEquipment().find((tool) => tool.name === 'Oven')
    assert.deepEqual(oven, { name: 'Oven', enabled: true })

    // Re-running migrations is idempotent and leaves data intact.
    assert.equal(runMigrations(database), defaultMigrations.length)
    assert.equal(store.list().length, 1)
  } finally {
    database.close()
  }
})

test('failed migration rolls back schema changes and user_version', () => {
  const database = new DatabaseSync(':memory:')
  try {
    const migrations: Migration[] = [
      {
        version: 1,
        name: 'create-sample-table',
        up: (db) => {
          db.exec('CREATE TABLE sample (id TEXT PRIMARY KEY)')
        },
      },
      {
        version: 2,
        name: 'broken-migration',
        up: (db) => {
          db.exec('CREATE TABLE partial_table (id TEXT PRIMARY KEY)')
          throw new Error('simulated failure')
        },
      },
    ]

    assert.throws(
      () => runMigrations(database, migrations),
      /Failed to apply migration v2 \(broken-migration\): simulated failure/,
    )
    assert.equal(getSchemaVersion(database), 1)

    const partialTable = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'partial_table'")
      .get()
    assert.equal(partialTable, undefined)
  } finally {
    database.close()
  }
})

test('database newer than supported schema version fails fast', () => {
  const database = new DatabaseSync(':memory:')
  try {
    const futureVersion = defaultMigrations.length + 5
    database.exec(`PRAGMA user_version = ${futureVersion}`)

    assert.throws(
      () => new KitchenDatabase(database),
      new RegExp(`Database schema version ${futureVersion} is newer than supported version ${defaultMigrations.length}`),
    )
  } finally {
    database.close()
  }
})

test('a database that already has the newer tables upgrades without losing them', () => {
  const database = new DatabaseSync(':memory:')
  try {
    // Simulate a database whose tables were created on startup, before versioned migrations.
    runMigrations(database, defaultMigrations.slice(0, 6))
    database.exec('DROP INDEX idx_pantry_items_use_by')
    database.exec('PRAGMA user_version = 0')
    database.exec(`
      INSERT INTO pantry_history (item_id, name, amount, category, use_by, outcome, recorded_at)
      VALUES ('eaten-1', 'Milk', '1 l', 'Dairy', NULL, 'consumed', '2030-04-20T10:00:00.000Z');
      INSERT INTO reminder_settings (id, lead_days) VALUES (1, 7);
      INSERT INTO shopping_items (id, name, unit, quantity, created_at)
      VALUES ('buy-1', 'Spinach', 'g', 150, '2030-04-20T10:00:00.000Z');
      INSERT INTO shopping_item_recipes (item_id, recipe_id, recipe_name)
      VALUES ('buy-1', 'green-goddess-bowl', 'Green goddess bowl');
    `)

    const store = openFirstHousehold(database)
    assert.equal(getSchemaVersion(database), defaultMigrations.length)
    assert.deepEqual(store.listHistory().map(({ id, outcome }) => ({ id, outcome })), [{ id: 'eaten-1', outcome: 'consumed' }])
    assert.deepEqual(store.getReminderSettings(), { leadDays: 7 })
    assert.deepEqual(store.shoppingList.list().map(({ name, recipes }) => ({ name, recipes })), [
      { name: 'Spinach', recipes: ['Green goddess bowl'] },
    ])
  } finally {
    database.close()
  }
})
