import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { PantryStore } from '../src/store.js'
import { withApi } from './helpers.js'

const milk = { name: 'Milk', amount: '1 l', category: 'Dairy', useBy: '2030-03-01' }
const bread = { name: 'Bread', amount: '1 loaf', category: 'Bakery', useBy: null }

test('consumed and discarded items leave the pantry and appear in history, newest first', async () => {
  await withApi(async ({ send }) => {
    assert.deepEqual((await send('GET', '/api/history')).body, { history: [] })
    const first = (await send('POST', '/api/pantry', milk)).body.item
    const second = (await send('POST', '/api/pantry', bread)).body.item

    assert.equal((await send('POST', `/api/pantry/${first.id}/outcome`, { outcome: 'consumed' })).status, 201)
    assert.equal((await send('POST', `/api/pantry/${second.id}/outcome`, { outcome: 'discarded' })).status, 201)
    assert.deepEqual((await send('GET', '/api/pantry')).body.items, [])

    const { history } = (await send('GET', '/api/history')).body
    assert.deepEqual(
      history.map(({ recordedAt, ...entry }: { recordedAt: string }) => {
        assert.ok(!Number.isNaN(Date.parse(recordedAt)))
        return entry
      }),
      [
        { ...bread, id: second.id, outcome: 'discarded' },
        { ...milk, id: first.id, outcome: 'consumed' },
      ],
    )
  })
})

test('an item never gets a second outcome', async () => {
  await withApi(async ({ send }) => {
    const { id } = (await send('POST', '/api/pantry', milk)).body.item
    const path = `/api/pantry/${id}/outcome`
    assert.equal((await send('POST', path, { outcome: 'eaten' })).status, 400)

    const recorded = await send('POST', path, { outcome: 'consumed' })
    const repeated = await send('POST', path, { outcome: 'consumed' })
    assert.equal(repeated.status, 200)
    assert.deepEqual(repeated.body, recorded.body)
    assert.equal((await send('POST', path, { outcome: 'discarded' })).status, 409)
    assert.equal((await send('GET', '/api/history')).body.history.length, 1)
  })
})

test('plain removal is not recorded, and unknown items are not found', async () => {
  await withApi(async ({ send }) => {
    const { id } = (await send('POST', '/api/pantry', milk)).body.item
    assert.equal((await send('DELETE', `/api/pantry/${id}`)).status, 204)
    assert.equal((await send('POST', `/api/pantry/${id}/outcome`, { outcome: 'consumed' })).status, 404)
    assert.deepEqual((await send('GET', '/api/history')).body.history, [])
  })
})

test('history survives closing and reopening the database', () => {
  const directory = mkdtempSync(join(tmpdir(), 'catatouille-'))
  const path = join(directory, 'pantry.sqlite')
  try {
    let database = new DatabaseSync(path)
    const store = new PantryStore(database)
    store.recordOutcome(store.create({ ...milk, category: 'Dairy' }).id, 'discarded')
    const before = store.listHistory()
    database.close()

    database = new DatabaseSync(path)
    assert.equal(before.length, 1)
    assert.deepEqual(new PantryStore(database).listHistory(), before)
    database.close()
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
