import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  categoryCatalog,
  getCategoryEntry,
  normalizeCategoryValue,
} from '../src/categories.js'
import { createPantryItemSchema, updatePantryItemSchema } from '../src/schemas.js'
import { KitchenDatabase } from '../src/kitchenDatabase.js'
import { openFirstHousehold } from './helpers.js'

test('category catalog defines distinct icon names and validates create/update payloads', () => {
  const icons = new Set(categoryCatalog.map((entry) => entry.icon))
  assert.equal(icons.size, categoryCatalog.length)

  for (const entry of categoryCatalog) {
    assert.deepEqual(getCategoryEntry(entry.name), entry)
    assert.equal(
      createPantryItemSchema.safeParse({
        name: 'Item',
        amount: '1',
        category: entry.name,
        useBy: null,
      }).success,
      true,
    )
    assert.equal(updatePantryItemSchema.safeParse({ category: entry.name }).success, true)
  }

  assert.equal(
    createPantryItemSchema.safeParse({
      name: 'Item',
      amount: '1',
      category: 'dairy products',
      useBy: null,
    }).success,
    false,
  )
  assert.equal(updatePantryItemSchema.safeParse({ category: 'Frozen' }).success, false)
})

test('category normalization maps known free-text values and flags unmapped ones', () => {
  assert.deepEqual(normalizeCategoryValue('dairy'), { category: 'Dairy', mapped: true })
  assert.deepEqual(normalizeCategoryValue('  Dairy Products  '), { category: 'Dairy', mapped: true })
  assert.deepEqual(normalizeCategoryValue('Vegetables'), { category: 'Produce', mapped: true })
  assert.deepEqual(normalizeCategoryValue('dry goods'), { category: 'Pantry', mapped: true })
  assert.deepEqual(normalizeCategoryValue('Snack bars'), { category: 'Other', mapped: false })
})

test('KitchenDatabase migrates legacy free-text categories and reports unmapped rows', () => {
  const database = new DatabaseSync(':memory:')
  try {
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

    const insert = database.prepare(`
      INSERT INTO pantry_items (id, name, amount, category, use_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    insert.run('1', 'Milk', '1 L', 'dairy products', null, '2030-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z')
    insert.run('2', 'Carrots', '500 g', 'Vegetables', null, '2030-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z')
    insert.run('3', 'Rice', '1 kg', 'Pantry', null, '2030-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z')
    insert.run('4', 'Popcorn', '1 bag', 'Movie snacks', null, '2030-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z')

    const originalWarn = console.warn
    const warnings: unknown[][] = []
    console.warn = (...args: unknown[]) => {
      warnings.push(args)
    }

    let kitchen: KitchenDatabase
    try {
      kitchen = new KitchenDatabase(database)
    } finally {
      console.warn = originalWarn
    }

    assert.equal(kitchen.categoryMigrationReport.updatedCount, 3)
    assert.deepEqual(kitchen.categoryMigrationReport.unmappedCategories, [
      { id: '4', originalCategory: 'Movie snacks' },
    ])
    assert.equal(warnings.length, 1)

    const store = openFirstHousehold(database)
    assert.equal(store.get('1')?.category, 'Dairy')
    assert.equal(store.get('2')?.category, 'Produce')
    assert.equal(store.get('3')?.category, 'Pantry')
    assert.equal(store.get('4')?.category, 'Other')
  } finally {
    database.close()
  }
})
