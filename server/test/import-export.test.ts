import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withApi } from './helpers.js'

const milk = { name: 'Milk', amount: '1 l', category: 'Dairy', useBy: '2030-03-01' }
const rice = { name: 'Rice', amount: '1 kg', category: 'Pantry', useBy: null }

function file(items: unknown[], equipment: string[] = []) {
  return { format: 'catatouille-pantry', version: 1, items, equipment }
}

test('an export imports into an empty pantry unchanged', async () => {
  let exported: any
  await withApi(async ({ send }) => {
    await send('POST', '/api/pantry', milk)
    await send('POST', '/api/pantry', rice)
    await send('PUT', '/api/equipment', { equipment: ['Oven', 'Blender'] })
    exported = (await send('GET', '/api/export')).body
    assert.deepEqual(exported.items, [milk, rice])
  })

  await withApi(async ({ send }) => {
    await send('PUT', '/api/equipment', { equipment: ['Stovetop'] })
    const imported = await send('POST', '/api/import', exported)
    assert.equal(imported.status, 200)
    assert.deepEqual(imported.body, { importedCount: 2, skippedCount: 0 })

    const again = (await send('GET', '/api/export')).body
    assert.deepEqual(again.items, exported.items)
    assert.deepEqual(again.equipment, exported.equipment)
  })
})

test('invalid rows are reported and nothing is written', async () => {
  await withApi(async ({ send }) => {
    const result = await send('POST', '/api/import', file([
      milk,
      { ...rice, useBy: '2030-02-30' },
      { ...rice, name: '' },
      { ...rice, extra: true },
    ], ['Oven']))
    assert.equal(result.status, 400)
    assert.deepEqual(
      result.body.issues.map((issue: { field: string }) => issue.field),
      ['items.1.useBy', 'items.2.name', 'items.3'],
    )
    assert.deepEqual((await send('GET', '/api/pantry')).body.items, [])
    const { equipment } = (await send('GET', '/api/equipment')).body
    assert.ok(equipment.every((tool: { enabled: boolean }) => !tool.enabled))
  })
})

test('duplicates stop the import until the caller chooses skip or keep', async () => {
  await withApi(async ({ send }) => {
    await send('POST', '/api/pantry', milk)
    const data = file([{ ...milk, name: 'MILK' }, rice, rice])

    const reported = await send('POST', '/api/import', data)
    assert.equal(reported.status, 409)
    assert.deepEqual(reported.body.duplicates, [
      { row: 1, name: 'MILK', reason: 'already-in-pantry' },
      { row: 3, name: 'Rice', reason: 'repeated-in-file' },
    ])
    assert.equal((await send('GET', '/api/pantry')).body.items.length, 1)

    const skipped = await send('POST', '/api/import?duplicates=skip', data)
    assert.deepEqual(skipped.body, { importedCount: 1, skippedCount: 2 })
    assert.equal((await send('GET', '/api/pantry')).body.items.length, 2)

    const kept = await send('POST', '/api/import?duplicates=keep', data)
    assert.deepEqual(kept.body, { importedCount: 3, skippedCount: 0 })
    assert.equal((await send('POST', '/api/import?duplicates=maybe', data)).status, 400)
  })
})

test('a write failure part-way through rolls the whole import back', async (context) => {
  context.mock.method(console, 'error', () => {})
  await withApi(async ({ database, send }) => {
    database.exec(`
      CREATE TRIGGER fail_rice BEFORE INSERT ON pantry_items WHEN NEW.name = 'Rice'
      BEGIN SELECT RAISE(ABORT, 'disk problem'); END
    `)
    const failed = await send('POST', '/api/import', file([milk, rice], ['Oven']))
    assert.equal(failed.status, 500)
    assert.deepEqual((await send('GET', '/api/pantry')).body.items, [])

    database.exec('DROP TRIGGER fail_rice')
    assert.equal((await send('POST', '/api/import', file([milk, rice]))).status, 200)
  })
})

test('other files, other versions and oversized files are refused', async () => {
  await withApi(async ({ send }) => {
    assert.equal((await send('POST', '/api/import', { items: [] })).status, 400)
    assert.equal((await send('POST', '/api/import', { ...file([]), version: 2 })).status, 400)

    const large = await send('POST', '/api/import', JSON.stringify(file([])) + ' '.repeat(5 * 1024 * 1024))
    assert.equal(large.status, 413)
    assert.equal(large.body.error, 'Request body is too large')
    assert.deepEqual((await send('GET', '/api/pantry')).body.items, [])
  })
})
