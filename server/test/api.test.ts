import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { createApiServer } from '../src/api.js'
import { PantryStore } from '../src/store.js'

test('pantry API validates and supports item CRUD', async () => {
  const database = new DatabaseSync(':memory:')
  const server = createApiServer(new PantryStore(database))

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    server.close()
    database.close()
    throw new Error('Test API did not bind to a TCP port')
  }
  const baseUrl = `http://127.0.0.1:${address.port}`

  try {
    const health = await fetch(`${baseUrl}/api/health`)
    assert.equal(health.status, 200)
    const healthBody = await health.json() as {
      status: string
      database: string
      uptimeSeconds: number
    }
    assert.equal(healthBody.status, 'ok')
    assert.equal(healthBody.database, 'ok')
    assert.equal(typeof healthBody.uptimeSeconds, 'number')

    const equipmentResponse = await fetch(`${baseUrl}/api/equipment`)
    const equipmentBody = await equipmentResponse.json() as { equipment: Array<{ name: string; enabled: boolean }> }
    assert.ok(equipmentBody.equipment.length > 0)
    assert.ok(equipmentBody.equipment.every((tool) => !tool.enabled))

    const equipmentUpdate = await fetch(`${baseUrl}/api/equipment`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ equipment: ['Oven'] }),
    })
    assert.equal(equipmentUpdate.status, 200)
    const updatedEquipmentBody = await equipmentUpdate.json() as {
      equipment: Array<{ name: string; enabled: boolean }>
    }
    assert.ok(updatedEquipmentBody.equipment.some((tool) => tool.name === 'Oven' && tool.enabled))

    const invalidEquipment = await fetch(`${baseUrl}/api/equipment`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ equipment: ['Microwave'] }),
    })
    assert.equal(invalidEquipment.status, 400)

    const invalidDate = await fetch(`${baseUrl}/api/pantry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Spinach',
        amount: '1 bag',
        category: 'Produce',
        useBy: '2030-02-30',
      }),
    })
    assert.equal(invalidDate.status, 400)

    const invalidCategory = await fetch(`${baseUrl}/api/pantry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Spinach',
        amount: '1 bag',
        category: 'Unknown',
        useBy: null,
      }),
    })
    assert.equal(invalidCategory.status, 400)

    const malformedId = await fetch(`${baseUrl}/api/pantry/%`, { method: 'DELETE' })
    assert.equal(malformedId.status, 400)

    const createdResponse = await fetch(`${baseUrl}/api/pantry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: ' Spinach ',
        amount: '1 bag',
        category: 'Produce',
        useBy: '2030-03-01',
      }),
    })
    assert.equal(createdResponse.status, 201)
    const createdBody = await createdResponse.json() as { item: { id: string; name: string; useBy: string } }
    assert.equal(createdBody.item.name, 'Spinach')
    assert.equal(createdBody.item.useBy, '2030-03-01')
    assert.ok(createdBody.item.id)

    const recipesResponse = await fetch(`${baseUrl}/api/recipes`)
    const recipesBody = await recipesResponse.json() as { recipes: Array<{ id: string }> }
    assert.ok(recipesBody.recipes.some((recipe) => recipe.id === 'green-goddess-bowl'))
    assert.ok(recipesBody.recipes.some((recipe) => recipe.id === 'tomato-toast'))

    const listResponse = await fetch(`${baseUrl}/api/pantry`)
    const listBody = await listResponse.json() as { items: Array<{ id: string }> }
    assert.deepEqual(listBody.items.map((item) => item.id), [createdBody.item.id])

    const updatedResponse = await fetch(`${baseUrl}/api/pantry/${createdBody.item.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '2 bags', useBy: null }),
    })
    assert.equal(updatedResponse.status, 200)
    const updatedBody = await updatedResponse.json() as { item: { amount: string; useBy: string | null } }
    assert.equal(updatedBody.item.amount, '2 bags')
    assert.equal(updatedBody.item.useBy, null)

    const deletedResponse = await fetch(`${baseUrl}/api/pantry/${createdBody.item.id}`, {
      method: 'DELETE',
    })
    assert.equal(deletedResponse.status, 204)

    const emptyListResponse = await fetch(`${baseUrl}/api/pantry`)
    const emptyListBody = await emptyListResponse.json() as { items: unknown[] }
    assert.deepEqual(emptyListBody.items, [])
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
    database.close()
  }
})

async function startTestServer(database: DatabaseSync) {
  const store = new PantryStore(database)
  const server = createApiServer(store)

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    server.close()
    throw new Error('Test API did not bind to a TCP port')
  }

  return { server, store, baseUrl: `http://127.0.0.1:${address.port}` }
}

test('favorite recipes can be saved, listed, unsaved, and survive a restart', async () => {
  const database = new DatabaseSync(':memory:')
  const { server, store, baseUrl } = await startTestServer(database)

  try {
    const initialState = await fetch(`${baseUrl}/api/favorites`)
    assert.equal(initialState.status, 200)
    assert.deepEqual(await initialState.json(), { favorites: [] })

    const saveResponse = await fetch(`${baseUrl}/api/favorites/green-goddess-bowl`, { method: 'PUT' })
    assert.equal(saveResponse.status, 200)
    const savedBody = await saveResponse.json() as {
      favorite: { recipeId: string; available: boolean; name: string | null; savedAt: string }
    }
    assert.equal(savedBody.favorite.recipeId, 'green-goddess-bowl')
    assert.equal(savedBody.favorite.available, true)
    assert.equal(savedBody.favorite.name, 'Green goddess bowl')
    assert.ok(savedBody.favorite.savedAt)

    const repeatSave = await fetch(`${baseUrl}/api/favorites/green-goddess-bowl`, { method: 'PUT' })
    assert.equal(repeatSave.status, 200)
    const repeatedBody = await repeatSave.json() as { favorite: { savedAt: string } }
    assert.equal(repeatedBody.favorite.savedAt, savedBody.favorite.savedAt)

    const unknownRecipe = await fetch(`${baseUrl}/api/favorites/not-a-recipe`, { method: 'PUT' })
    assert.equal(unknownRecipe.status, 404)

    store.saveFavorite('retired-recipe')

    const restartedStore = new PantryStore(database)
    assert.deepEqual(
      restartedStore.listFavorites().map((favorite) => favorite.recipeId).sort(),
      ['green-goddess-bowl', 'retired-recipe'],
    )

    const listResponse = await fetch(`${baseUrl}/api/favorites`)
    assert.equal(listResponse.status, 200)
    const listBody = await listResponse.json() as {
      favorites: Array<{ recipeId: string; available: boolean; name: string | null }>
    }
    assert.deepEqual(
      listBody.favorites.map((favorite) => favorite.recipeId).sort(),
      ['green-goddess-bowl', 'retired-recipe'],
    )
    const stale = listBody.favorites.find((favorite) => favorite.recipeId === 'retired-recipe')
    assert.equal(stale?.available, false)
    assert.equal(stale?.name, null)

    const removeResponse = await fetch(`${baseUrl}/api/favorites/green-goddess-bowl`, { method: 'DELETE' })
    assert.equal(removeResponse.status, 204)

    const removingUnsaved = await fetch(`${baseUrl}/api/favorites/green-goddess-bowl`, { method: 'DELETE' })
    assert.equal(removingUnsaved.status, 204)

    const finalState = await fetch(`${baseUrl}/api/favorites`)
    const finalBody = await finalState.json() as { favorites: Array<{ recipeId: string }> }
    assert.deepEqual(finalBody.favorites.map((favorite) => favorite.recipeId), ['retired-recipe'])
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
    database.close()
  }
})
