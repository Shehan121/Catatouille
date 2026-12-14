import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { equipmentOptions, isEquipmentName, type EquipmentName } from './catalog.js'
import type { CreatePantryItem, UpdatePantryItem } from './schemas.js'

export type PantryItem = {
  id: string
  name: string
  amount: string
  category: string
  useBy: string | null
  createdAt: string
  updatedAt: string
}

export type KitchenEquipment = {
  name: EquipmentName
  enabled: boolean
}

export type FavoriteRecipe = {
  recipeId: string
  savedAt: string
}

function readText(row: Record<string, unknown>, field: string): string {
  const value = row[field]
  if (typeof value !== 'string') {
    throw new Error(`Unexpected value for pantry field "${field}"`)
  }
  return value
}

function mapPantryRow(row: Record<string, unknown>): PantryItem {
  const useBy = row.useBy
  if (useBy !== null && typeof useBy !== 'string') {
    throw new Error('Unexpected value for pantry field "useBy"')
  }

  return {
    id: readText(row, 'id'),
    name: readText(row, 'name'),
    amount: readText(row, 'amount'),
    category: readText(row, 'category'),
    useBy,
    createdAt: readText(row, 'createdAt'),
    updatedAt: readText(row, 'updatedAt'),
  }
}

const itemColumns = `
  id,
  name,
  amount,
  category,
  use_by AS useBy,
  created_at AS createdAt,
  updated_at AS updatedAt
`

export class PantryStore {
  constructor(private readonly database: DatabaseSync) {
    this.database.exec(`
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
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS kitchen_equipment (
        name TEXT PRIMARY KEY NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1))
      )
    `)
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS favorite_recipes (
        recipe_id TEXT PRIMARY KEY NOT NULL,
        saved_at TEXT NOT NULL
      )
    `)

    const insertEquipment = this.database.prepare(
      'INSERT OR IGNORE INTO kitchen_equipment (name, enabled) VALUES (?, 0)',
    )
    for (const name of equipmentOptions) insertEquipment.run(name)
  }

  list(): PantryItem[] {
    const rows = this.database
      .prepare(`
        SELECT ${itemColumns}
        FROM pantry_items
        ORDER BY use_by IS NULL, use_by, name COLLATE NOCASE
      `)
      .all()

    return rows.map(mapPantryRow)
  }

  get(id: string): PantryItem | undefined {
    const row = this.database
      .prepare(`SELECT ${itemColumns} FROM pantry_items WHERE id = ?`)
      .get(id)

    return row ? mapPantryRow(row) : undefined
  }

  create(input: CreatePantryItem): PantryItem {
    const id = randomUUID()
    const now = new Date().toISOString()

    this.database
      .prepare(`
        INSERT INTO pantry_items (id, name, amount, category, use_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, input.name, input.amount, input.category, input.useBy ?? null, now, now)

    const created = this.get(id)
    if (!created) throw new Error('Pantry item was not available after insert')
    return created
  }

  update(id: string, patch: UpdatePantryItem): PantryItem | undefined {
    const current = this.get(id)
    if (!current) return undefined

    const next = { ...current, ...patch, updatedAt: new Date().toISOString() }
    this.database
      .prepare(`
        UPDATE pantry_items
        SET name = ?, amount = ?, category = ?, use_by = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(next.name, next.amount, next.category, next.useBy, next.updatedAt, id)

    const updated = this.get(id)
    if (!updated) throw new Error('Pantry item was not available after update')
    return updated
  }

  delete(id: string): boolean {
    const result = this.database.prepare('DELETE FROM pantry_items WHERE id = ?').run(id)
    return result.changes === 1
  }

  listFavorites(): FavoriteRecipe[] {
    const rows = this.database
      .prepare(`
        SELECT recipe_id AS recipeId, saved_at AS savedAt
        FROM favorite_recipes
        ORDER BY saved_at DESC, recipe_id
      `)
      .all()

    return rows.map((row) => {
      if (typeof row.recipeId !== 'string' || typeof row.savedAt !== 'string') {
        throw new Error('Unexpected favorite recipe row in database')
      }
      return { recipeId: row.recipeId, savedAt: row.savedAt }
    })
  }

  saveFavorite(recipeId: string): FavoriteRecipe {
    this.database
      .prepare('INSERT OR IGNORE INTO favorite_recipes (recipe_id, saved_at) VALUES (?, ?)')
      .run(recipeId, new Date().toISOString())

    const row = this.database
      .prepare('SELECT recipe_id AS recipeId, saved_at AS savedAt FROM favorite_recipes WHERE recipe_id = ?')
      .get(recipeId)
    if (!row || typeof row.recipeId !== 'string' || typeof row.savedAt !== 'string') {
      throw new Error('Favorite recipe was not available after insert')
    }

    return { recipeId: row.recipeId, savedAt: row.savedAt }
  }

  removeFavorite(recipeId: string): boolean {
    const result = this.database.prepare('DELETE FROM favorite_recipes WHERE recipe_id = ?').run(recipeId)
    return result.changes === 1
  }

  listEquipment(): KitchenEquipment[] {
    const rows = this.database
      .prepare('SELECT name, enabled FROM kitchen_equipment ORDER BY name')
      .all()

    return rows.map((row) => {
      if (typeof row.name !== 'string' || !isEquipmentName(row.name)) {
        throw new Error('Unexpected kitchen equipment name in database')
      }
      if (typeof row.enabled !== 'number') {
        throw new Error('Unexpected kitchen equipment setting in database')
      }
      return { name: row.name, enabled: row.enabled === 1 }
    })
  }

  setEquipment(enabledNames: EquipmentName[]): KitchenEquipment[] {
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare('UPDATE kitchen_equipment SET enabled = 0').run()
      const enable = this.database.prepare(
        'UPDATE kitchen_equipment SET enabled = 1 WHERE name = ?',
      )
      for (const name of enabledNames) enable.run(name)
      this.database.exec('COMMIT')
    } catch (error: unknown) {
      this.database.exec('ROLLBACK')
      throw error
    }

    return this.listEquipment()
  }
}
