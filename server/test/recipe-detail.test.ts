import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recipeCatalog } from '../src/catalog.js'
import { formatQuantity, scaleIngredients } from '../src/nutrition.js'
import { withApi } from './helpers.js'

test('every recipe has steps whose times add up and that name no ingredient amount', () => {
  for (const recipe of recipeCatalog) {
    assert.ok(recipe.steps.length > 1, recipe.id)
    assert.equal(recipe.steps.reduce((sum, step) => sum + step.minutes, 0), recipe.minutes, recipe.id)
    for (const { text } of recipe.steps) assert.doesNotMatch(text, /\d\s?(g|ml|tbsp|cloves?|slices?)\b/, recipe.id)
  }
})

test('recipe details cover recipes that the pantry does not suggest', async () => {
  await withApi(async ({ send, store }) => {
    store.create({ name: 'Ripe avocado', amount: '2', category: 'Produce', useBy: null })

    const { status, body } = await send('GET', '/api/recipes/green-goddess-bowl')
    assert.equal(status, 200)
    assert.equal(body.recipe.servings, 2)
    assert.deepEqual(body.recipe.ingredients[0], { label: 'Spinach', quantity: 150, unit: 'g', pantryItem: null })
    assert.equal(body.recipe.ingredients[1].pantryItem, 'Ripe avocado')
    assert.ok(body.recipe.steps.length > 0)

    // Needs an oven, which this kitchen does not have, so it is not among the ideas.
    assert.equal((await send('GET', '/api/recipes/tomato-toast')).body.recipe.requiredEquipment[0], 'Oven')
    assert.equal((await send('GET', '/api/recipes/unknown')).status, 404)
    assert.equal((await send('GET', '/api/recipes/%')).status, 400)
  })
})

test('the shopping list gets the amounts for the chosen servings', async () => {
  await withApi(async ({ send }) => {
    const added = await send('POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl', servings: 3 })
    assert.equal(added.status, 200)
    assert.deepEqual(
      Object.fromEntries(added.body.items.map((item: { name: string; amount: string }) => [item.name, item.amount])),
      { Avocado: '1½', 'Greek yogurt': '300 g', Spinach: '225 g' },
    )
    for (const servings of [0, 1.5, 25]) {
      const refused = await send('POST', '/api/shopping-list/recipes', { recipeId: 'tomato-toast', servings })
      assert.equal(refused.status, 400)
    }
  })
})

test('scaled amounts are written in quarters and never disappear', () => {
  const curry = recipeCatalog.find((recipe) => recipe.id === 'chickpea-curry')!
  assert.deepEqual(
    scaleIngredients(curry, 1).map((ingredient) => formatQuantity(ingredient)),
    ['120 g', '100 ml', '50 g', '¼', '½ clove'],
  )
  assert.equal(formatQuantity({ quantity: 2.5, unit: 'slice' }), '2½ slices')
  assert.equal(formatQuantity({ quantity: 0.01, unit: 'tbsp' }), '¼ tbsp')
})
