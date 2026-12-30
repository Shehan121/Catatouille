import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withApi, type TestApi } from './helpers.js'

async function addItems(send: TestApi['send'], names: string[]): Promise<string[]> {
  const ids: string[] = []
  for (const name of names) {
    const { body } = await send('POST', '/api/pantry', { name, amount: '1', category: 'Other', useBy: '2030-03-01' })
    ids.push(body.item.id)
  }
  return ids
}

test('bulk removal records an outcome for each item and can be repeated safely', async () => {
  await withApi(async ({ send, store }) => {
    const [milk, bread, rice] = await addItems(send, ['Milk', 'Bread', 'Rice'])
    const removal = { action: 'remove', ids: [milk, bread], outcome: 'discarded' }

    const removed = await send('POST', '/api/pantry/bulk', removal)
    assert.equal(removed.status, 200)
    assert.deepEqual(removed.body, { succeeded: [milk, bread], failed: [] })
    assert.deepEqual(store.list().map((item) => item.id), [rice])
    assert.deepEqual(store.listHistory().map((entry) => entry.outcome), ['discarded', 'discarded'])

    // For example after an answer that was lost on the way.
    assert.deepEqual((await send('POST', '/api/pantry/bulk', removal)).body, removed.body)
    assert.equal(store.listHistory().length, 2)

    assert.deepEqual(
      (await send('POST', '/api/pantry/bulk', { action: 'remove', ids: [rice], outcome: null })).body,
      { succeeded: [rice], failed: [] },
    )
    assert.equal(store.listHistory().length, 2)
  })
})

test('bulk changes report the items that could not be changed and keep the rest', async () => {
  await withApi(async ({ send, store }) => {
    const [milk, bread] = await addItems(send, ['Milk', 'Bread'])
    await send('POST', `/api/pantry/${bread}/outcome`, { outcome: 'consumed' })

    assert.deepEqual(
      (await send('POST', '/api/pantry/bulk', {
        action: 'update',
        ids: [milk, bread],
        changes: { category: 'Dairy', useBy: null },
      })).body,
      { succeeded: [milk], failed: [{ id: bread, reason: 'not-found' }] },
    )
    const updated = store.get(milk)
    assert.equal(updated?.category, 'Dairy')
    assert.equal(updated?.useBy, null)
    assert.equal(updated?.name, 'Milk')

    assert.deepEqual(
      (await send('POST', '/api/pantry/bulk', { action: 'remove', ids: [bread, milk, 'gone'], outcome: 'discarded' })).body,
      {
        succeeded: [milk],
        failed: [{ id: bread, reason: 'conflict' }, { id: 'gone', reason: 'not-found' }],
      },
    )
  })
})

test('an invalid bulk request changes nothing', async () => {
  await withApi(async ({ send, store }) => {
    const [milk] = await addItems(send, ['Milk'])
    const invalid = [
      { action: 'remove', ids: [milk] },
      { action: 'remove', ids: [], outcome: null },
      { action: 'remove', ids: [milk, milk], outcome: null },
      { action: 'update', ids: [milk], changes: {} },
      { action: 'update', ids: [milk], changes: { name: 'Everything' } },
      { action: 'update', ids: [milk], changes: { useBy: '2030-02-30' } },
      { action: 'eat', ids: [milk] },
    ]
    for (const body of invalid) {
      assert.equal((await send('POST', '/api/pantry/bulk', body)).status, 400, JSON.stringify(body))
    }
    assert.equal(store.list()[0].category, 'Other')
  })
})

test('an unexpected failure part way undoes the whole bulk change', async () => {
  await withApi(async ({ send, store, database }) => {
    const [milk, bread] = await addItems(send, ['Milk', 'Bread'])
    database.exec(`
      CREATE TRIGGER fail_bread BEFORE DELETE ON pantry_items WHEN OLD.name = 'Bread'
      BEGIN SELECT RAISE(ABORT, 'disk trouble'); END
    `)
    assert.throws(() => store.applyToMany({ action: 'remove', ids: [milk, bread], outcome: 'consumed' }))
    assert.equal(store.list().length, 2)
    assert.equal(store.listHistory().length, 0)
  })
})

test('a whole imported pantry fits in one bulk request', async () => {
  await withApi(async ({ send }) => {
    const ids = Array.from({ length: 5_000 }, () => crypto.randomUUID())
    const { status, body } = await send('POST', '/api/pantry/bulk', { action: 'remove', ids, outcome: null })
    assert.equal(status, 200)
    assert.equal(body.failed.length, 5_000)
  })
})
