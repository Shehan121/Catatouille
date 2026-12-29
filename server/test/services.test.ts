import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { RecipeTemplate } from '../src/catalog.js'
import { getExpiryNotifications, getRecipeSuggestions } from '../src/services.js'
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
  assert.deepEqual(withoutEquipment.map(({ id }) => id), ['green-goddess-bowl'])

  const withOven = getRecipeSuggestions(items, ['Oven'], '2030-01-10')
  assert.equal(withOven[0].id, 'green-goddess-bowl')
  const toast = withOven.find(({ id }) => id === 'tomato-toast')
  assert.ok(toast)
  assert.deepEqual(toast.missingIngredients, ['Bread'])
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
      ingredients: [
        { label: 'Spinach', aliases: ['spinach'] },
        { label: 'Leafy green', aliases: ['spinach', 'kale'] },
      ],
      requiredEquipment: [],
      minutes: 10,
      estimatedCaloriesPerServing: 150,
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
      ingredients: [
        { label: 'Spinach', aliases: ['spinach'] },
        { label: 'Bread', aliases: ['bread'] },
      ],
      requiredEquipment: [],
      minutes: 15,
      estimatedCaloriesPerServing: 200,
    },
    {
      id: 'one-ingredient-urgent',
      name: 'Urgent one-item dish',
      description: 'One ingredient expiring today',
      ingredients: [
        { label: 'Avocado', aliases: ['avocado'] },
        { label: 'Cheese', aliases: ['cheddar'] },
      ],
      requiredEquipment: [],
      minutes: 10,
      estimatedCaloriesPerServing: 180,
    },
    {
      id: 'two-ingredients-urgent',
      name: 'Urgent two-item dish',
      description: 'Two ingredients including urgent item',
      ingredients: [
        { label: 'Spinach', aliases: ['spinach'] },
        { label: 'Avocado', aliases: ['avocado'] },
      ],
      requiredEquipment: [],
      minutes: 12,
      estimatedCaloriesPerServing: 220,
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
