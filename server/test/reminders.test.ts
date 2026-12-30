import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  describeReminders,
  recordDelivered,
  selectUndelivered,
} from '../../src/lib/reminderNotifications.js'
import { getCalendarToday, getExpiryNotifications, type ExpiryNotification } from '../src/services.js'
import { PantryStore } from '../src/store.js'
import { withApi } from './helpers.js'

function reminder(itemId: string, useBy: string): ExpiryNotification {
  return { itemId, itemName: itemId, useBy, daysUntilUseBy: 1, message: 'Use tomorrow' }
}

test('reminder lead time is validated and changes which items are listed', async () => {
  await withApi(async ({ store, send }) => {
    const inFiveDays = getCalendarToday(new Date(Date.now() + 5 * 86_400_000))
    store.create({ name: 'Milk', amount: '1 L', category: 'Dairy', useBy: inFiveDays })
    store.create({ name: 'Rice', amount: '1 kg', category: 'Pantry', useBy: null })

    assert.deepEqual((await send('GET', '/api/reminder-settings')).body, { settings: { leadDays: 3 } })
    assert.deepEqual((await send('GET', '/api/notifications')).body.notifications, [])

    const saved = await send('PUT', '/api/reminder-settings', { leadDays: 7 })
    assert.deepEqual(saved, { status: 200, body: { settings: { leadDays: 7 } } })
    const listed = (await send('GET', '/api/notifications')).body.notifications
    assert.deepEqual(listed.map((item: ExpiryNotification) => item.itemName), ['Milk'])

    for (const leadDays of [-1, 15, 1.5, '3', null]) {
      assert.equal((await send('PUT', '/api/reminder-settings', { leadDays })).status, 400)
    }
    assert.equal(store.getReminderSettings().leadDays, 7)
  })
})

test('a lead time of zero lists only items due today or overdue', () => {
  const item = (id: string, useBy: string) => ({
    id, name: id, amount: '1', category: 'Other' as const, useBy, createdAt: '', updatedAt: '',
  })
  const items = [item('overdue', '2030-01-09'), item('today', '2030-01-10'), item('tomorrow', '2030-01-11')]
  assert.deepEqual(
    getExpiryNotifications(items, '2030-01-10', 0).map(({ itemId }) => itemId),
    ['overdue', 'today'],
  )
})

test('reopening the store keeps the saved lead time', () => {
  const database = new DatabaseSync(':memory:')
  try {
    new PantryStore(database).setReminderSettings({ leadDays: 0 })
    assert.equal(new PantryStore(database).getReminderSettings().leadDays, 0)
  } finally {
    database.close()
  }
})

test('an item and date is announced once, and again only when its date changes', () => {
  const milk = reminder('milk', '2030-01-11')
  const delivered = recordDelivered([milk], [], new Date('2030-01-10'))
  assert.deepEqual(selectUndelivered([milk], delivered), [])
  assert.deepEqual(
    selectUndelivered([reminder('milk', '2030-01-12'), reminder('eggs', '2030-01-11')], delivered)
      .map(({ itemId }) => itemId),
    ['milk', 'eggs'],
  )
  // Leaving the list (for example a shorter lead time) does not reset it.
  assert.deepEqual(selectUndelivered([milk], recordDelivered([], delivered, new Date('2030-01-10'))), [])
})

test('old deliveries are forgotten unless the item is still listed', () => {
  const old = reminder('old', '2029-01-01')
  const now = new Date('2030-01-10')
  assert.deepEqual(recordDelivered([], ['old:2029-01-01'], now), [])
  assert.deepEqual(recordDelivered([old], ['old:2029-01-01'], now), ['old:2029-01-01'])
})

test('several reminders are grouped into one short notification', () => {
  assert.deepEqual(describeReminders([reminder('milk', '2030-01-11')]), { title: 'milk', body: 'Use tomorrow' })
  const many = describeReminders(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => reminder(id, '2030-01-11')))
  assert.equal(many.title, '6 pantry items need attention')
  assert.equal(many.body.split('\n').at(-1), 'and 2 more')
})
