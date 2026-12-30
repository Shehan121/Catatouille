import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { equipmentOptions, isEquipmentName, type EquipmentName } from './catalog.js'
import { isPantryCategory, normalizeCategoryValue, type PantryCategory } from './categories.js'
import {
  pantryOutcomes,
  type BulkPantryRequest,
  type CreatePantryItem,
  type PantryImport,
  type PantryOutcome,
  type ReminderSettings,
  type UpdatePantryItem,
} from './schemas.js'
import { defaultReminderLeadDays } from './services.js'
import { ShoppingListStore } from './shoppingList.js'

export type PantryItem = {
  id: string
  name: string
  amount: string
  category: PantryCategory
  useBy: string | null
  createdAt: string
  updatedAt: string
}

export type CategoryMigrationReport = {
  updatedCount: number
  unmappedCategories: Array<{ id: string; originalCategory: string }>
}

export type KitchenEquipment = {
  name: EquipmentName
  enabled: boolean
}

export type FavoriteRecipe = {
  recipeId: string
  savedAt: string
}

export type HistoryEntry = {
  id: string
  name: string
  amount: string
  category: string
  useBy: string | null
  outcome: PantryOutcome
  recordedAt: string
}

export type OutcomeResult =
  | { status: 'recorded' | 'already-recorded'; entry: HistoryEntry }
  | { status: 'conflict'; entry: HistoryEntry }
  | { status: 'not-found' }

export type BulkFailureReason = 'not-found' | 'conflict'

export type BulkResult = {
  succeeded: string[]
  failed: Array<{ id: string; reason: BulkFailureReason }>
}

export const duplicateModes = ['report', 'skip', 'keep'] as const
export type DuplicateMode = typeof duplicateModes[number]

export type ImportDuplicate = {
  row: number
  name: string
  reason: 'already-in-pantry' | 'repeated-in-file'
}

export type ImportResult =
  | { status: 'duplicates'; duplicates: ImportDuplicate[] }
  | { status: 'imported'; importedCount: number; skippedCount: number }

function duplicateKey(item: CreatePantryItem): string {
  return JSON.stringify([
    item.name.toLowerCase(),
    item.amount.toLowerCase(),
    item.category,
    item.useBy,
  ])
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
  const category = readText(row, 'category')
  if (!isPantryCategory(category)) {
    throw new Error(`Unexpected category "${category}" in pantry database`)
  }

  return {
    id: readText(row, 'id'),
    name: readText(row, 'name'),
    amount: readText(row, 'amount'),
    category,
    useBy,
    createdAt: readText(row, 'createdAt'),
    updatedAt: readText(row, 'updatedAt'),
  }
}

function mapHistoryRow(row: Record<string, unknown>): HistoryEntry {
  const useBy = row.useBy
  if (useBy !== null && typeof useBy !== 'string') {
    throw new Error('Unexpected value for history field "useBy"')
  }
  const outcome = pantryOutcomes.find((option) => option === row.outcome)
  if (!outcome) throw new Error('Unexpected outcome in pantry history')

  return {
    id: readText(row, 'id'),
    name: readText(row, 'name'),
    amount: readText(row, 'amount'),
    category: readText(row, 'category'),
    useBy,
    outcome,
    recordedAt: readText(row, 'recordedAt'),
  }
}

const historyColumns = `
  item_id AS id,
  name,
  amount,
  category,
  use_by AS useBy,
  outcome,
  recorded_at AS recordedAt
`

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
  readonly categoryMigrationReport: CategoryMigrationReport
  readonly shoppingList: ShoppingListStore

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
    // Keyed by the original item id, so one item can never have two outcomes.
    this.database.exec(`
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

    this.database.exec(`
      CREATE TABLE IF NOT EXISTS reminder_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        lead_days INTEGER NOT NULL CHECK (lead_days >= 0)
      )
    `)
    this.database
      .prepare('INSERT OR IGNORE INTO reminder_settings (id, lead_days) VALUES (1, ?)')
      .run(defaultReminderLeadDays)

    const insertEquipment = this.database.prepare(
      'INSERT OR IGNORE INTO kitchen_equipment (name, enabled) VALUES (?, 0)',
    )
    for (const name of equipmentOptions) insertEquipment.run(name)

    this.shoppingList = new ShoppingListStore(this.database)
    this.categoryMigrationReport = this.migrateLegacyCategories()
  }

  private migrateLegacyCategories(): CategoryMigrationReport {
    const rows = this.database.prepare('SELECT id, category FROM pantry_items').all()
    const pendingUpdates: Array<{ id: string; originalCategory: string; nextCategory: PantryCategory; mapped: boolean }> = []

    for (const row of rows) {
      const id = readText(row, 'id')
      const originalCategory = readText(row, 'category')
      if (isPantryCategory(originalCategory)) continue

      const normalized = normalizeCategoryValue(originalCategory)
      pendingUpdates.push({
        id,
        originalCategory,
        nextCategory: normalized.category,
        mapped: normalized.mapped,
      })
    }

    if (pendingUpdates.length === 0) {
      return { updatedCount: 0, unmappedCategories: [] }
    }

    const unmappedCategories: Array<{ id: string; originalCategory: string }> = []
    this.database.exec('BEGIN IMMEDIATE')
    try {
      const updateCategory = this.database.prepare('UPDATE pantry_items SET category = ? WHERE id = ?')
      for (const update of pendingUpdates) {
        updateCategory.run(update.nextCategory, update.id)
        if (!update.mapped) {
          unmappedCategories.push({ id: update.id, originalCategory: update.originalCategory })
        }
      }
      this.database.exec('COMMIT')
    } catch (error: unknown) {
      this.database.exec('ROLLBACK')
      throw error
    }

    if (unmappedCategories.length > 0) {
      console.warn(
        `Migrated ${unmappedCategories.length} pantry item(s) with unmapped categories to "Other":`,
        unmappedCategories,
      )
    }

    return {
      updatedCount: pendingUpdates.length,
      unmappedCategories,
    }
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

  /** Moves an item from the active pantry into the history in one step. */
  recordOutcome(id: string, outcome: PantryOutcome): OutcomeResult {
    return this.transaction<OutcomeResult>(() => this.moveToHistory(id, outcome))
  }

  /**
   * Applies one change to many items. Items that are gone or already recorded
   * differently are reported and skipped; an unexpected error undoes everything.
   */
  applyToMany(request: BulkPantryRequest): BulkResult {
    return this.transaction<BulkResult>(() => {
      const result: BulkResult = { succeeded: [], failed: [] }
      for (const id of request.ids) {
        const failure = this.applyToOne(id, request)
        if (failure) result.failed.push({ id, reason: failure })
        else result.succeeded.push(id)
      }
      return result
    })
  }

  private applyToOne(id: string, request: BulkPantryRequest): BulkFailureReason | null {
    if (request.action === 'update') return this.update(id, request.changes) ? null : 'not-found'
    if (request.outcome === null) return this.delete(id) ? null : 'not-found'

    const { status } = this.moveToHistory(id, request.outcome)
    return status === 'not-found' || status === 'conflict' ? status : null
  }

  /** Must run inside a transaction. */
  private moveToHistory(id: string, outcome: PantryOutcome): OutcomeResult {
    const recorded = this.getHistoryEntry(id)
    if (recorded) {
      return {
        status: recorded.outcome === outcome ? 'already-recorded' : 'conflict',
        entry: recorded,
      }
    }

    const item = this.get(id)
    if (!item) return { status: 'not-found' }

    this.database
      .prepare(`
        INSERT INTO pantry_history (item_id, name, amount, category, use_by, outcome, recorded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, item.name, item.amount, item.category, item.useBy, outcome, new Date().toISOString())
    this.delete(id)

    const entry = this.getHistoryEntry(id)
    if (!entry) throw new Error('History entry was not available after insert')
    return { status: 'recorded', entry }
  }

  /** Newest first. */
  listHistory(): HistoryEntry[] {
    return this.database
      .prepare(`SELECT ${historyColumns} FROM pantry_history ORDER BY recorded_at DESC, rowid DESC`)
      .all()
      .map(mapHistoryRow)
  }

  private getHistoryEntry(id: string): HistoryEntry | undefined {
    const row = this.database
      .prepare(`SELECT ${historyColumns} FROM pantry_history WHERE item_id = ?`)
      .get(id)
    return row ? mapHistoryRow(row) : undefined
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

  getReminderSettings(): ReminderSettings {
    const row = this.database.prepare('SELECT lead_days AS leadDays FROM reminder_settings WHERE id = 1').get()
    if (typeof row?.leadDays !== 'number') {
      throw new Error('Unexpected reminder settings in database')
    }
    return { leadDays: row.leadDays }
  }

  setReminderSettings(settings: ReminderSettings): ReminderSettings {
    this.database
      .prepare('UPDATE reminder_settings SET lead_days = ? WHERE id = 1')
      .run(settings.leadDays)
    return this.getReminderSettings()
  }

  setEquipment(enabledNames: EquipmentName[]): KitchenEquipment[] {
    this.transaction(() => this.writeEquipment(enabledNames))
    return this.listEquipment()
  }

  /**
   * Adds every item and replaces the equipment settings, or writes nothing.
   * In `report` mode any duplicate stops the import so the caller can decide.
   */
  importPantry(data: PantryImport, mode: DuplicateMode): ImportResult {
    return this.transaction<ImportResult>(() => {
      const inPantry = new Set(this.list().map(duplicateKey))
      const inFile = new Set<string>()
      const duplicates: ImportDuplicate[] = []
      const uniqueItems: CreatePantryItem[] = []

      data.items.forEach((item, index) => {
        const key = duplicateKey(item)
        if (inPantry.has(key)) {
          duplicates.push({ row: index + 1, name: item.name, reason: 'already-in-pantry' })
        } else if (inFile.has(key)) {
          duplicates.push({ row: index + 1, name: item.name, reason: 'repeated-in-file' })
        } else {
          uniqueItems.push(item)
        }
        inFile.add(key)
      })

      if (mode === 'report' && duplicates.length > 0) return { status: 'duplicates', duplicates }

      const items = mode === 'keep' ? data.items : uniqueItems
      for (const item of items) this.create(item)
      this.writeEquipment(data.equipment)
      return {
        status: 'imported',
        importedCount: items.length,
        skippedCount: data.items.length - items.length,
      }
    })
  }

  private writeEquipment(enabledNames: EquipmentName[]): void {
    this.database.prepare('UPDATE kitchen_equipment SET enabled = 0').run()
    const enable = this.database.prepare('UPDATE kitchen_equipment SET enabled = 1 WHERE name = ?')
    for (const name of enabledNames) enable.run(name)
  }

  private transaction<T>(work: () => T): T {
    this.database.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.database.exec('COMMIT')
      return result
    } catch (error: unknown) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }
}
