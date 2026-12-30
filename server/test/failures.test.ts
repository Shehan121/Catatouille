import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withApi } from './helpers.js'

const milk = { name: 'Milk', amount: '1 l', category: 'Dairy', useBy: null }

test('a storage failure is a 500 without internal details, and a retry succeeds', async (context) => {
  context.mock.method(console, 'error', () => {})
  await withApi(async ({ database, send }) => {
    database.exec(`
      CREATE TRIGGER fail_insert BEFORE INSERT ON pantry_items
      BEGIN SELECT RAISE(ABORT, 'secret storage detail'); END
    `)
    const failed = await send('POST', '/api/pantry', milk)
    assert.equal(failed.status, 500)
    assert.deepEqual(failed.body, { error: 'Internal server error' })

    database.exec('DROP TRIGGER fail_insert')
    assert.equal((await send('POST', '/api/pantry', milk)).status, 201)
    assert.equal((await send('GET', '/api/pantry')).body.items.length, 1)
  })
})

test('a failed outcome leaves the item in the pantry so it can be retried', async (context) => {
  context.mock.method(console, 'error', () => {})
  await withApi(async ({ database, send }) => {
    const { id } = (await send('POST', '/api/pantry', milk)).body.item
    database.exec(`
      CREATE TRIGGER fail_delete BEFORE DELETE ON pantry_items
      BEGIN SELECT RAISE(ABORT, 'disk problem'); END
    `)
    const path = `/api/pantry/${id}/outcome`
    assert.equal((await send('POST', path, { outcome: 'consumed' })).status, 500)
    assert.equal((await send('GET', '/api/pantry')).body.items.length, 1)
    assert.deepEqual((await send('GET', '/api/history')).body.history, [])

    database.exec('DROP TRIGGER fail_delete')
    assert.equal((await send('POST', path, { outcome: 'consumed' })).status, 201)
  })
})

test('requests the client can fix are 4xx with a readable reason', async () => {
  await withApi(async ({ send }) => {
    const malformed = await send('POST', '/api/pantry', '{')
    assert.equal(malformed.status, 400)
    assert.equal(malformed.body.error, 'Request body must contain valid JSON')

    const large = await send('POST', '/api/pantry', { ...milk, name: 'x'.repeat(200_000) })
    assert.equal(large.status, 413)

    const invalid = await send('POST', '/api/pantry', { ...milk, name: '' })
    assert.equal(invalid.status, 400)
    assert.equal(invalid.body.issues[0].field, 'name')
  })
})
