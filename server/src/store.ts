import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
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
}
