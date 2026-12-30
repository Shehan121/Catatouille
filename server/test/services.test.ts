import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findRecipeTemplate, recipeCatalog, type RecipeIngredient, type RecipeTemplate } from '../src/catalog.js'
import { estimateCaloriesPerServing, formatQuantity } from '../src/nutrition.js'
import { getCalendarToday, getExpiryNotifications, getRecipeSuggestions, getSavedRecipes } from '../src/services.js'
import type { PantryItem } from '../src/store.js'

function pantryItem(id: string, name: string, useBy: string | null): PantryItem {
  return {
    id,
    name,
    amount: '1 piece',
    category: 'Produce',
    useBy,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
  }
}

function ingredient(label: string, aliases: string[]): RecipeIngredient {
  return { label, aliases, caloriesPer100g: 50, quantity: 100, unit: 'g' }
}

test('expiry reminders include overdue items through the next three days', () => {
  const items = [
    pantryItem('overdue', 'Old spinach', '2030-01-09'),
    pantryItem('today', 'Avocado', '2030-01-10'),
    pantryItem('soon', 'Yogurt', '2030-01-13'),
    pantryItem('later', 'Tomatoes', '2030-01-14'),
    pantryItem('no-date', 'Rice', null),
  ]

  const reminders = getExpiryNotifications(items, '2030-01-10')

  assert.deepEqual(reminders.map(({ itemId }) => itemId), ['overdue', 'today', 'soon'])
  assert.deepEqual(reminders.map(({ message }) => message), [
    'Past its use-by date',
    'Use today',
    'Use in 3 days',
  ])
})

test('recipe ideas use pantry matches, honor equipment, and rank well-matched recipes first', () => {
  const items = [
    pantryItem('spinach', 'Baby spinach', '2030-01-10'),
    pantryItem('avocado', 'Avocados', '2030-01-11'),
    pantryItem('yogurt', 'Greek yogurt', '2030-01-12'),
    pantryItem('tomatoes', 'Cherry tomatoes', '2030-01-10'),
  ]

  const withoutEquipment = getRecipeSuggestions(items, [], '2030-01-10')
  assert.equal(withoutEquipment[0].id, 'green-goddess-bowl')
  assert.ok(withoutEquipment.every(({ requiredEquipment }) => requiredEquipment.length === 0))

  const withOven = getRecipeSuggestions(items, ['Oven'], '2030-01-10')
  assert.equal(withOven[0].id, 'green-goddess-bowl')
  const toast = withOven.find(({ id }) => id === 'tomato-toast')
  assert.ok(toast)
  assert.deepEqual(toast.missingIngredients, ['Bread'])
})

test('saved recipes resolve catalog details and tolerate stale ids', () => {
  const saved = getSavedRecipes([
    { recipeId: 'green-goddess-bowl', savedAt: '2030-01-02T00:00:00.000Z' },
    { recipeId: 'retired-recipe', savedAt: '2030-01-01T00:00:00.000Z' },
  ])

  assert.equal(saved.length, 2)

  assert.equal(saved[0].available, true)
  assert.equal(saved[0].name, 'Green goddess bowl')
  assert.equal(saved[0].minutes, 20)
  const bowl = findRecipeTemplate('green-goddess-bowl')
  assert.ok(bowl)
  assert.equal(saved[0].estimatedCaloriesPerServing, estimateCaloriesPerServing(bowl))

  assert.equal(saved[1].available, false)
  assert.equal(saved[1].name, null)
  assert.equal(saved[1].description, null)
  assert.equal(saved[1].minutes, null)
  assert.equal(saved[1].estimatedCaloriesPerServing, null)
  assert.equal(saved[1].recipeId, 'retired-recipe')
})

test('getCalendarToday uses local or configured timezone around UTC midnight', () => {
  const lateUtc = new Date('2030-01-10T23:30:00.000Z')
  assert.equal(getCalendarToday(lateUtc, 'Pacific/Auckland'), '2030-01-11')
  assert.equal(getCalendarToday(lateUtc, 'America/Los_Angeles'), '2030-01-10')

  const earlyUtc = new Date('2030-01-10T01:00:00.000Z')
  assert.equal(getCalendarToday(earlyUtc, 'America/New_York'), '2030-01-09')
  assert.equal(getCalendarToday(earlyUtc, 'Asia/Colombo'), '2030-01-10')
})

test('expiry reminders honor three-day boundary in timezone offsets ahead of and behind UTC', () => {
  const items = [
    pantryItem('due-jan-10', 'Spinach', '2030-01-10'),
    pantryItem('due-jan-13', 'Yogurt', '2030-01-13'),
    pantryItem('due-jan-14', 'Carrots', '2030-01-14'),
  ]

  // At 2030-01-10T23:30Z, Auckland is already on 2030-01-11 while Los Angeles is still on 2030-01-10.
  const instant = new Date('2030-01-10T23:30:00.000Z')

  const aucklandReminders = getExpiryNotifications(items, getCalendarToday(instant, 'Pacific/Auckland'))
  assert.deepEqual(aucklandReminders.map(({ itemId, message }) => ({ itemId, message })), [
    { itemId: 'due-jan-10', message: 'Past its use-by date' },
    { itemId: 'due-jan-13', message: 'Use in 2 days' },
    { itemId: 'due-jan-14', message: 'Use in 3 days' },
  ])

  const laReminders = getExpiryNotifications(items, getCalendarToday(instant, 'America/Los_Angeles'))
  assert.deepEqual(laReminders.map(({ itemId, message }) => ({ itemId, message })), [
    { itemId: 'due-jan-10', message: 'Use today' },
    { itemId: 'due-jan-13', message: 'Use in 3 days' },
  ])
})

test('ingredient matching rejects derivative false positives and substring collisions', () => {
  const items = [
    pantryItem('ketchup', 'Tomato ketchup', '2030-01-11'),
    pantryItem('paste', 'Tomato paste', '2030-01-11'),
    pantryItem('oil', 'Avocado oil', '2030-01-11'),
    pantryItem('stockpot', 'Stockpot', '2030-01-11'),
    pantryItem('breadsticks', 'Breadsticks', '2030-01-11'),
  ]

  const suggestions = getRecipeSuggestions(items, ['Oven', 'Stovetop', 'Blender'], '2030-01-10')
  assert.deepEqual(suggestions, [])
})

test('ingredient matching handles plurals, hyphens, and catalog aliases', () => {
  const items = [
    pantryItem('tomatoes', 'Sun-dried tomato', '2030-01-11'),
    pantryItem('bread', 'Sourdough', '2030-01-12'),
    pantryItem('yoghurt', 'Plain yoghurt', '2030-01-12'),
    pantryItem('broth', 'Vegetable broth', '2030-01-13'),
    pantryItem('spinach', 'Baby spinach', '2030-01-14'),
  ]

  const suggestions = getRecipeSuggestions(items, ['Oven', 'Stovetop', 'Blender'], '2030-01-10')
  const toast = suggestions.find(({ id }) => id === 'tomato-toast')
  assert.ok(toast)
  assert.deepEqual(toast.matchedIngredients, ['Sun-dried tomato', 'Baby spinach', 'Sourdough'])
  assert.deepEqual(toast.missingIngredients, [])

  const soup = suggestions.find(({ id }) => id === 'spinach-soup')
  assert.ok(soup)
  assert.deepEqual(soup.matchedIngredients, ['Baby spinach', 'Plain yoghurt', 'Vegetable broth'])
  assert.deepEqual(soup.missingIngredients, [])
})

test('a single pantry item cannot satisfy more than one ingredient in the same recipe', () => {
  const customCatalog: RecipeTemplate[] = [
    {
      id: 'double-greens',
      name: 'Double greens',
      description: 'Needs two distinct pantry items',
      servings: 2,
      ingredients: [
        ingredient('Spinach', ['spinach']),
        ingredient('Leafy green', ['spinach', 'kale']),
      ],
      requiredEquipment: [],
      minutes: 10,
    },
  ]

  const oneItem = [pantryItem('spinach', 'Baby spinach', '2030-01-11')]
  const singleMatch = getRecipeSuggestions(oneItem, [], '2030-01-10', customCatalog)
  assert.equal(singleMatch.length, 1)
  assert.deepEqual(singleMatch[0].matchedIngredients, ['Baby spinach'])
  assert.deepEqual(singleMatch[0].missingIngredients, ['Leafy green'])

  const twoItems = [
    pantryItem('spinach', 'Baby spinach', '2030-01-11'),
    pantryItem('kale', 'Tuscan kale', '2030-01-12'),
  ]
  const dualMatch = getRecipeSuggestions(twoItems, [], '2030-01-10', customCatalog)
  assert.equal(dualMatch.length, 1)
  assert.deepEqual(dualMatch[0].matchedIngredients, ['Baby spinach', 'Tuscan kale'])
  assert.deepEqual(dualMatch[0].missingIngredients, [])
})

test('recipe ranking favors more matched ingredients first, then soonest use-by date', () => {
  const customCatalog: RecipeTemplate[] = [
    {
      id: 'two-ingredients-later',
      name: 'Later two-item dish',
      description: 'Two ingredients expiring later',
      servings: 2,
      ingredients: [
        ingredient('Spinach', ['spinach']),
        ingredient('Bread', ['bread']),
      ],
      requiredEquipment: [],
      minutes: 15,
    },
    {
      id: 'one-ingredient-urgent',
      name: 'Urgent one-item dish',
      description: 'One ingredient expiring today',
      servings: 2,
      ingredients: [
        ingredient('Avocado', ['avocado']),
        ingredient('Cheese', ['cheddar']),
      ],
      requiredEquipment: [],
      minutes: 10,
    },
    {
      id: 'two-ingredients-urgent',
      name: 'Urgent two-item dish',
      description: 'Two ingredients including urgent item',
      servings: 2,
      ingredients: [
        ingredient('Spinach', ['spinach']),
        ingredient('Avocado', ['avocado']),
      ],
      requiredEquipment: [],
      minutes: 12,
    },
  ]

  const items = [
    pantryItem('spinach', 'Spinach', '2030-01-20'),
    pantryItem('bread', 'Bread', '2030-01-25'),
    pantryItem('avocado', 'Avocado', '2030-01-10'),
  ]

  const ranked = getRecipeSuggestions(items, [], '2030-01-10', customCatalog)
  assert.deepEqual(
    ranked.map(({ id }) => id),
    ['two-ingredients-urgent', 'two-ingredients-later', 'one-ingredient-urgent'],
  )
})

test('ranking weighs pantry coverage against how soon matched food is due', () => {
  const recipe = (id: string, names: string[]): RecipeTemplate => ({
    id,
    name: id,
    description: id,
    servings: 2,
    ingredients: names.map((name) => ingredient(name, [name])),
    requiredEquipment: [],
    minutes: 10,
  })
  const catalog = [
    recipe('three-of-four', ['rice', 'beans', 'corn', 'lime']),
    recipe('two-of-three-due', ['milk', 'rice', 'oats']),
    recipe('two-of-three-expired', ['cream', 'rice', 'oats']),
  ]
  const items = [
    pantryItem('rice', 'Rice', null),
    pantryItem('beans', 'Beans', null),
    pantryItem('corn', 'Corn', null),
    pantryItem('milk', 'Milk', '2030-01-11'),
    pantryItem('cream', 'Cream', '2030-01-08'),
  ]

  assert.deepEqual(
    getRecipeSuggestions(items, [], '2030-01-10', catalog).map(({ id }) => id),
    ['two-of-three-due', 'three-of-four', 'two-of-three-expired'],
  )
})

test('an item past its date is only used when nothing fresher matches', () => {
  const catalog: RecipeTemplate[] = [{
    id: 'milk',
    name: 'Milk',
    description: 'Milk',
    servings: 1,
    ingredients: [ingredient('Milk', ['milk'])],
    requiredEquipment: [],
    minutes: 1,
  }]
  const expired = pantryItem('old', 'Old milk', '2030-01-01')
  const undated = pantryItem('uht', 'Long-life milk', null)
  const due = pantryItem('fresh', 'Fresh milk', '2030-01-12')
  const match = (items: PantryItem[]) =>
    getRecipeSuggestions(items, [], '2030-01-10', catalog)[0].matchedIngredients

  assert.deepEqual(match([expired, undated, due]), ['Fresh milk'])
  assert.deepEqual(match([expired, undated]), ['Long-life milk'])
  assert.deepEqual(match([expired]), ['Old milk'])
})

test('suggestions list every ingredient with its amount and what is missing', () => {
  const [bowl] = getRecipeSuggestions([pantryItem('a', 'Ripe avocados', null)], [], '2030-01-10')
  assert.equal(bowl.id, 'green-goddess-bowl')
  assert.equal(bowl.servings, 2)
  assert.deepEqual(bowl.ingredients, [
    { label: 'Spinach', amount: '150 g', pantryItem: null },
    { label: 'Avocado', amount: '1', pantryItem: 'Ripe avocados' },
    { label: 'Greek yogurt', amount: '200 g', pantryItem: null },
  ])
  assert.deepEqual(bowl.missingIngredients, ['Spinach', 'Greek yogurt'])
})

test('calories per serving come from ingredient quantities', () => {
  const bread: RecipeIngredient = {
    label: 'Bread', aliases: ['bread'], caloriesPer100g: 250, gramsPerUnit: { slice: 40 }, quantity: 4, unit: 'slice',
  }
  const cheese: RecipeIngredient = {
    label: 'Cheese', aliases: ['cheese'], caloriesPer100g: 400, quantity: 50, unit: 'g',
  }
  // 4 slices * 40 g * 2.5 + 50 g * 4 = 600 kcal in total.
  assert.equal(estimateCaloriesPerServing({ ingredients: [bread, cheese], servings: 2 }), 300)
  assert.equal(estimateCaloriesPerServing({ ingredients: [bread, cheese], servings: 4 }), 150)
  assert.throws(
    () => estimateCaloriesPerServing({ ingredients: [{ ...cheese, unit: 'slice' }], servings: 1 }),
    /No weight is known for one slice of Cheese/,
  )
  assert.equal(formatQuantity(bread), '4 slices')
  assert.equal(formatQuantity({ quantity: 1, unit: 'clove' }), '1 clove')
})

test('every catalog recipe is complete and has a plausible calorie estimate', () => {
  assert.equal(new Set(recipeCatalog.map(({ id }) => id)).size, recipeCatalog.length)
  for (const recipe of recipeCatalog) {
    assert.ok(recipe.servings > 0 && recipe.minutes > 0, recipe.id)
    assert.equal(new Set(recipe.ingredients.map(({ label }) => label)).size, recipe.ingredients.length)
    const calories = estimateCaloriesPerServing(recipe)
    assert.ok(calories >= 50 && calories <= 1000, `${recipe.id}: ${calories} kcal`)

    // Each ingredient must be recognised when the pantry item is named after it.
    const pantry = recipe.ingredients.map(({ label, aliases }) => pantryItem(label, aliases[0], null))
    const suggestion = getRecipeSuggestions(pantry, recipe.requiredEquipment, '2030-01-10', [recipe])[0]
    assert.deepEqual(suggestion.missingIngredients, [], recipe.id)
  }
})

test('similar product names do not satisfy a different ingredient', () => {
  const allEquipment = ['Oven', 'Stovetop', 'Blender', 'Air fryer'] as const
  for (const name of [
    'Peanut butter', 'Banana bread', 'Garlic bread', 'Egg noodles', 'Rice cakes', 'Sweet potatoes',
    'Chocolate milk', 'Cream cheese', 'Potato chips', 'Apple juice', 'Oat cookies', 'Eggplant', 'Tortilla chips',
  ]) {
    const matches = getRecipeSuggestions([pantryItem('item', name, null)], [...allEquipment], '2030-01-10')
    assert.deepEqual(matches.map(({ id }) => id), [], name)
  }
  assert.ok(getRecipeSuggestions([pantryItem('item', 'Coconut milk', null)], [...allEquipment])
    .every(({ id }) => id === 'chickpea-curry'))
})
