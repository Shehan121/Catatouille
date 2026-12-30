import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { RecipeIngredient, RecipeTemplate } from './catalog.js'
import type { IngredientUnit } from './ingredients.js'
import { formatQuantity } from './nutrition.js'

export type ShoppingItem = {
  id: string
  name: string
  amount: string
  purchased: boolean
  /** Names of the recipes that need this item. */
  recipes: string[]
}

export type AddRecipeResult = {
  added: number
  combined: number
  alreadyListed: number
}

export type ShoppingNeed = Pick<RecipeIngredient, 'label' | 'quantity' | 'unit'>

function mapShoppingRow(row: Record<string, unknown>, recipes: string[]): ShoppingItem {
  const { id, name, quantity, unit, purchased } = row
  if (typeof id !== 'string' || typeof name !== 'string' || typeof unit !== 'string'
    || typeof quantity !== 'number' || typeof purchased !== 'number') {
    throw new Error('Unexpected value in shopping list database row')
  }
  return {
    id,
    name,
    amount: formatQuantity({ quantity, unit: unit as IngredientUnit }),
    purchased: purchased === 1,
    recipes,
  }
}

export class ShoppingListStore {
  constructor(private readonly database: DatabaseSync) {
    this.database.exec(`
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
  }

  list(): ShoppingItem[] {
    const recipesByItem = new Map<string, string[]>()
    const links = this.database
      .prepare('SELECT item_id AS itemId, recipe_name AS recipeName FROM shopping_item_recipes ORDER BY rowid')
      .all()
    for (const { itemId, recipeName } of links) {
      const names = recipesByItem.get(String(itemId)) ?? []
      names.push(String(recipeName))
      recipesByItem.set(String(itemId), names)
    }

    return this.database
      .prepare(`
        SELECT id, name, unit, quantity, purchased
        FROM shopping_items
        ORDER BY purchased, name COLLATE NOCASE, created_at
      `)
      .all()
      .map((row) => mapShoppingRow(row, recipesByItem.get(String(row.id)) ?? []))
  }

  /**
   * Adds what a recipe still needs. The same ingredient from another recipe is combined
   * into one line, and adding the same recipe twice does not double its amounts.
   */
  addRecipe(recipe: Pick<RecipeTemplate, 'id' | 'name'>, needs: ShoppingNeed[]): AddRecipeResult {
    const result: AddRecipeResult = { added: 0, combined: 0, alreadyListed: 0 }
    const findFromRecipe = this.database.prepare(`
      SELECT shopping_items.id
      FROM shopping_items
      JOIN shopping_item_recipes ON item_id = shopping_items.id
      WHERE name = ? AND unit = ? AND recipe_id = ?
    `)
    // A purchased line was bought for another recipe, so new needs start a new line.
    const findOpen = this.database.prepare(
      'SELECT id FROM shopping_items WHERE name = ? AND unit = ? AND purchased = 0 ORDER BY created_at',
    )
    const insert = this.database.prepare(
      'INSERT INTO shopping_items (id, name, unit, quantity, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    const increase = this.database.prepare('UPDATE shopping_items SET quantity = quantity + ? WHERE id = ?')
    const link = this.database.prepare(
      'INSERT INTO shopping_item_recipes (item_id, recipe_id, recipe_name) VALUES (?, ?, ?)',
    )

    this.database.exec('BEGIN IMMEDIATE')
    try {
      for (const { label, quantity, unit } of needs) {
        if (findFromRecipe.get(label, unit, recipe.id)) {
          result.alreadyListed += 1
          continue
        }

        const open = findOpen.get(label, unit)
        const id = open ? String(open.id) : randomUUID()
        if (open) {
          increase.run(quantity, id)
          result.combined += 1
        } else {
          insert.run(id, label, unit, quantity, new Date().toISOString())
          result.added += 1
        }
        link.run(id, recipe.id, recipe.name)
      }
      this.database.exec('COMMIT')
    } catch (error: unknown) {
      this.database.exec('ROLLBACK')
      throw error
    }
    return result
  }

  setPurchased(id: string, purchased: boolean): boolean {
    return this.database
      .prepare('UPDATE shopping_items SET purchased = ? WHERE id = ?')
      .run(purchased ? 1 : 0, id).changes === 1
  }

  delete(id: string): boolean {
    return this.database.prepare('DELETE FROM shopping_items WHERE id = ?').run(id).changes === 1
  }
}
