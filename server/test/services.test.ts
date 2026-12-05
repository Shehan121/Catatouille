import assert from 'node:assert/strict'
import { test } from 'node:test'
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
