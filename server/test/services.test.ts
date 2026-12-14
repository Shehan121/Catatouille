import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCalendarToday, getExpiryNotifications, getRecipeSuggestions } from '../src/services.js'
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
