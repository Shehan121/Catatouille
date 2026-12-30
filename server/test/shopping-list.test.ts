import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { recipeCatalog } from '../src/catalog.js'
import { getMissingIngredients } from '../src/services.js'
import type { ShoppingItem } from '../src/shoppingList.js'
import { PantryStore } from '../src/store.js'
import { withApi } from './helpers.js'

function amounts(items: ShoppingItem[]): Record<string, string> {
  return Object.fromEntries(items.map(({ name, amount }) => [name, amount]))
}

test('adding a recipe lists only what the pantry is missing', async () => {
  await withApi(async ({ store, send }) => {
    store.create({ name: 'Ripe avocados', amount: '2', category: 'Produce', useBy: null })
    const { status, body } = await send('POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl' })

    assert.equal(status, 200)
    assert.deepEqual(body.summary, { added: 2, combined: 0, alreadyListed: 0 })
    assert.deepEqual(amounts(body.items), { 'Greek yogurt': '200 g', Spinach: '150 g' })
    assert.deepEqual(body.items[0].recipes, ['Green goddess bowl'])
    assert.ok(body.items.every((item: ShoppingItem) => !item.purchased))
  })
})

test('a recipe the pantry fully covers adds nothing', async () => {
  await withApi(async ({ store, send }) => {
    for (const name of ['Spinach', 'Avocado', 'Greek yogurt']) {
      store.create({ name, amount: '1', category: 'Other', useBy: null })
    }
    const { body } = await send('POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl' })
    assert.deepEqual(body, { items: [], summary: { added: 0, combined: 0, alreadyListed: 0 } })
  })
})

test('shared ingredients are combined, and repeating a recipe changes nothing', async () => {
  await withApi(async ({ send }) => {
    await send('POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl' })
    const soup = await send('POST', '/api/shopping-list/recipes', { recipeId: 'spinach-soup' })
    assert.deepEqual(soup.body.summary, { added: 1, combined: 2, alreadyListed: 0 })
    const expected = { Avocado: '1', 'Greek yogurt': '350 g', Spinach: '450 g', Stock: '600 ml' }
    assert.deepEqual(amounts(soup.body.items), expected)
    const spinach = soup.body.items.find((item: ShoppingItem) => item.name === 'Spinach')
    assert.deepEqual(spinach.recipes, ['Green goddess bowl', 'Creamy spinach soup'])

    const again = await send('POST', '/api/shopping-list/recipes', { recipeId: 'spinach-soup' })
    assert.deepEqual(again.body.summary, { added: 0, combined: 0, alreadyListed: 3 })
    assert.deepEqual(amounts(again.body.items), expected)
  })
})

test('a new recipe does not add to a line that was already bought', async () => {
  await withApi(async ({ send }) => {
    const first = await send('POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl' })
    const spinach = first.body.items.find((item: ShoppingItem) => item.name === 'Spinach')
    await send('PATCH', `/api/shopping-list/${spinach.id}`, { purchased: true })

    const second = await send('POST', '/api/shopping-list/recipes', { recipeId: 'spinach-soup' })
    const lines = second.body.items
      .filter((item: ShoppingItem) => item.name === 'Spinach')
      .map(({ amount, purchased }: ShoppingItem) => ({ amount, purchased }))
    assert.deepEqual(lines, [{ amount: '300 g', purchased: false }, { amount: '150 g', purchased: true }])
  })
})

test('items can be marked purchased and removed, and bad requests are refused', async () => {
  await withApi(async ({ send }) => {
    const { body } = await send('POST', '/api/shopping-list/recipes', { recipeId: 'greek-salad' })
    const [item, other] = body.items as ShoppingItem[]

    const bought = await send('PATCH', `/api/shopping-list/${item.id}`, { purchased: true })
    assert.equal(bought.status, 200)
    assert.equal(bought.body.items.at(-1).id, item.id)
    assert.equal(bought.body.items.at(-1).purchased, true)
    assert.equal((await send('DELETE', `/api/shopping-list/${other.id}`)).status, 204)
    assert.equal((await send('DELETE', `/api/shopping-list/${other.id}`)).status, 404)
    assert.equal((await send('PATCH', '/api/shopping-list/unknown', { purchased: true })).status, 404)
    assert.equal((await send('PATCH', `/api/shopping-list/${item.id}`, { purchased: 'yes' })).status, 400)
    assert.equal((await send('DELETE', '/api/shopping-list/%')).status, 400)
    assert.equal((await send('POST', '/api/shopping-list/recipes', { recipeId: 'nope' })).status, 404)
    assert.equal((await send('POST', '/api/shopping-list/recipes', {})).status, 400)
  })
})

test('the shopping list survives reopening the database', () => {
  const database = new DatabaseSync(':memory:')
  try {
    const recipe = recipeCatalog[0]
    const list = new PantryStore(database).shoppingList
    list.addRecipe(recipe, getMissingIngredients(recipe, []))
    list.setPurchased(list.list()[0].id, true)
    const before = list.list()

    assert.equal(before.length, recipe.ingredients.length)
    assert.deepEqual(new PantryStore(database).shoppingList.list(), before)
  } finally {
    database.close()
  }
})
