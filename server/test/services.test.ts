import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getExpiryNotifications, getRecipeSuggestions, getSavedRecipes } from '../src/services.js'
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

test('saved recipes resolve catalog details and tolerate stale ids', () => {
  const saved = getSavedRecipes([
    { recipeId: 'green-goddess-bowl', savedAt: '2030-01-02T00:00:00.000Z' },
    { recipeId: 'retired-recipe', savedAt: '2030-01-01T00:00:00.000Z' },
  ])

  assert.equal(saved.length, 2)

  assert.equal(saved[0].available, true)
  assert.equal(saved[0].name, 'Green goddess bowl')
  assert.equal(saved[0].minutes, 20)
  assert.equal(saved[0].estimatedCaloriesPerServing, 420)

  assert.equal(saved[1].available, false)
  assert.equal(saved[1].name, null)
  assert.equal(saved[1].description, null)
  assert.equal(saved[1].minutes, null)
  assert.equal(saved[1].estimatedCaloriesPerServing, null)
  assert.equal(saved[1].recipeId, 'retired-recipe')
})
