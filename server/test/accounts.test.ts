import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { AttemptLimiter } from '../src/attempts.js'
import { KitchenDatabase } from '../src/kitchenDatabase.js'
import { defaultMigrations, runMigrations } from '../src/migrations.js'
import { password, withApi } from './helpers.js'

const milk = { name: 'Milk', amount: '1 l', category: 'Dairy', useBy: '2030-01-01' }

/** Every route that reads or changes household data. Add new ones here. */
const protectedRoutes: Array<[method: string, path: string, body?: unknown]> = [
  ['GET', '/api/pantry'],
  ['POST', '/api/pantry', milk],
  ['PATCH', '/api/pantry/any', { amount: '2' }],
  ['DELETE', '/api/pantry/any'],
  ['POST', '/api/pantry/any/outcome', { outcome: 'consumed' }],
  ['POST', '/api/pantry/bulk', { action: 'remove', ids: ['any'], outcome: null }],
  ['GET', '/api/history'],
  ['GET', '/api/equipment'],
  ['PUT', '/api/equipment', { equipment: [] }],
  ['GET', '/api/notifications'],
  ['GET', '/api/reminder-settings'],
  ['PUT', '/api/reminder-settings', { leadDays: 1 }],
  ['GET', '/api/recipes'],
  ['GET', '/api/recipes/green-goddess-bowl'],
  ['GET', '/api/favorites'],
  ['PUT', '/api/favorites/green-goddess-bowl'],
  ['DELETE', '/api/favorites/green-goddess-bowl'],
  ['GET', '/api/shopping-list'],
  ['POST', '/api/shopping-list/recipes', { recipeId: 'green-goddess-bowl' }],
  ['PATCH', '/api/shopping-list/any', { purchased: true }],
  ['DELETE', '/api/shopping-list/any'],
  ['GET', '/api/export'],
  ['POST', '/api/import', {}],
  ['GET', '/api/something-new'],
]

test('nothing but health and signing in works without a session', async () => {
  await withApi(async ({ baseUrl }) => {
    for (const cookie of ['', 'catatouille_session=', 'catatouille_session=made-up']) {
      for (const [method, path, body] of protectedRoutes) {
        const response = await fetch(`${baseUrl}${path}`, {
          method,
          headers: { cookie, 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        assert.equal(response.status, 401, `${method} ${path}`)
      }
    }
    assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200)
    assert.deepEqual(await (await fetch(`${baseUrl}/api/session`)).json(), {
      account: null,
      isSignUpOpen: true,
      isFirstAccount: false,
    })
  })
})

test('one household can neither see nor change the data of another', async () => {
  await withApi(async ({ send, signUp }) => {
    const other = await signUp('neighbor@example.com')
    const { item } = (await send('POST', '/api/pantry', { ...milk, name: 'Avocado' })).body
    const eaten = (await send('POST', '/api/pantry', milk)).body.item
    await send('POST', `/api/pantry/${eaten.id}/outcome`, { outcome: 'consumed' })
    await send('PUT', '/api/equipment', { equipment: ['Oven'] })
    await send('PUT', '/api/reminder-settings', { leadDays: 14 })
    await send('PUT', '/api/favorites/tomato-toast')
    const bought = (await send('POST', '/api/shopping-list/recipes', { recipeId: 'greek-salad' })).body.items[0]

    async function readEverything(as: typeof send) {
      const paths = [
        'pantry', 'history', 'equipment', 'notifications', 'reminder-settings',
        'recipes', 'favorites', 'shopping-list', 'recipes/green-goddess-bowl',
      ]
      return Object.fromEntries(await Promise.all(paths.map(async (path) => [path, (await as('GET', `/api/${path}`)).body])))
    }

    const theirs = await readEverything(other.send)
    assert.deepEqual(theirs.pantry.items, [])
    assert.deepEqual(theirs.history.history, [])
    assert.ok(theirs.equipment.equipment.every((tool: { enabled: boolean }) => !tool.enabled))
    assert.deepEqual(theirs.notifications.notifications, [])
    assert.equal(theirs['reminder-settings'].settings.leadDays, 3)
    assert.deepEqual(theirs.recipes.recipes, [])
    assert.deepEqual(theirs.favorites.favorites, [])
    assert.deepEqual(theirs['shopping-list'].items, [])
    assert.doesNotMatch(JSON.stringify(theirs['recipes/green-goddess-bowl']), /"pantryItem":"/)
    const exported = (await other.send('GET', '/api/export')).body
    assert.deepEqual([exported.items, exported.equipment], [[], []])

    // Knowing an id is not enough, and the answer does not reveal that it exists.
    const before = await readEverything(send)
    assert.equal((await other.send('PATCH', `/api/pantry/${item.id}`, { amount: '9' })).status, 404)
    assert.equal((await other.send('DELETE', `/api/pantry/${item.id}`)).status, 404)
    assert.equal((await other.send('POST', `/api/pantry/${item.id}/outcome`, { outcome: 'discarded' })).status, 404)
    assert.equal((await other.send('POST', `/api/pantry/${eaten.id}/outcome`, { outcome: 'consumed' })).status, 404)
    const bulk = await other.send('POST', '/api/pantry/bulk', { action: 'remove', ids: [item.id], outcome: null })
    assert.deepEqual(bulk.body, { succeeded: [], failed: [{ id: item.id, reason: 'not-found' }] })
    assert.equal((await other.send('PATCH', `/api/shopping-list/${bought.id}`, { purchased: true })).status, 404)
    assert.equal((await other.send('DELETE', `/api/shopping-list/${bought.id}`)).status, 404)

    // The same changes for their own household leave this one alone.
    await other.send('PUT', '/api/equipment', { equipment: ['Blender'] })
    await other.send('PUT', '/api/reminder-settings', { leadDays: 0 })
    await other.send('PUT', '/api/favorites/tomato-toast')
    await other.send('DELETE', '/api/favorites/tomato-toast')
    const added = await other.send('POST', '/api/shopping-list/recipes', { recipeId: 'greek-salad' })
    assert.equal(added.body.summary.combined + added.body.summary.alreadyListed, 0)
    await other.send('POST', '/api/import?duplicates=report', { ...exported, items: [{ ...milk, name: 'Avocado' }] })
    assert.deepEqual(await readEverything(send), before)
  })
})

test('sign in, sign out and wrong passwords', async () => {
  await withApi(async ({ baseUrl, send, cookie }) => {
    const signIn = (body: unknown) => fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

    const wrong = await signIn({ email: 'cook@example.com', password: 'not the password' })
    const unknown = await signIn({ email: 'nobody@example.com', password })
    assert.deepEqual([wrong.status, unknown.status], [403, 403])
    assert.deepEqual(await wrong.json(), await unknown.json())

    const right = await signIn({ email: ' Cook@Example.com ', password })
    assert.equal(right.status, 200)
    const [setCookie] = right.headers.getSetCookie()
    assert.match(setCookie, /HttpOnly; SameSite=Strict$/)
    assert.notEqual(setCookie.split(';')[0], cookie)

    // Signing out ends the session on the server, not only in the browser.
    assert.equal((await send('GET', '/api/session')).body.account.email, 'cook@example.com')
    assert.equal((await send('DELETE', '/api/session')).status, 204)
    assert.equal((await send('GET', '/api/pantry')).status, 401)
    assert.equal((await fetch(`${baseUrl}/api/pantry`, { headers: { cookie: setCookie.split(';')[0] } })).status, 200)
  })
})

test('sign up checks its input and can be switched off', async () => {
  await withApi(async ({ send }) => {
    const signUp = (email: string, secret = password) => send('POST', '/api/accounts', { email, password: secret })
    assert.equal((await signUp('not-an-email')).status, 400)
    assert.equal((await signUp('new@example.com', 'too short')).status, 400)
    assert.equal((await signUp('COOK@example.com')).status, 409)
  })
  // The helper creates the first account, which always works.
  await withApi(async ({ send }) => {
    assert.equal((await send('POST', '/api/accounts', { email: 'new@example.com', password })).status, 403)
    assert.equal((await send('GET', '/api/session')).body.isSignUpOpen, false)
  }, new DatabaseSync(':memory:'), { isSignUpOpen: false })
})

test('cookies are marked secure behind https', async () => {
  const isSecure = async (baseUrl: string, headers: Record<string, string>) => {
    const response = await fetch(`${baseUrl}/api/session`, { method: 'DELETE', headers })
    return response.headers.getSetCookie()[0].endsWith('; Secure')
  }
  await withApi(async ({ baseUrl }) => {
    assert.equal(await isSecure(baseUrl, {}), false)
    assert.equal(await isSecure(baseUrl, { 'x-forwarded-proto': 'https' }), true)
  })
  await withApi(async ({ baseUrl }) => {
    assert.equal(await isSecure(baseUrl, {}), true)
  }, new DatabaseSync(':memory:'), { hasSecureCookies: true })
})

test('password guessing is slowed down per email address', async () => {
  const limiter = new AttemptLimiter(2)
  assert.deepEqual([1, 2, 3].map(() => limiter.tryAttempt('a', 0)), [true, true, false])
  assert.equal(limiter.tryAttempt('b', 0), true)
  assert.equal(limiter.tryAttempt('a', 15 * 60 * 1000), true)

  await withApi(async ({ send }) => {
    const guesses = await Promise.all(Array.from({ length: 11 }, () =>
      send('POST', '/api/session', { email: 'cook@example.com', password: 'guess' })))
    assert.deepEqual(guesses.map(({ status }) => status).sort(), [...Array(10).fill(403), 429])
    assert.equal((await send('POST', '/api/session', { email: 'cook@example.com', password })).status, 429)
  })
})

test('sessions expire, and neither passwords nor session tokens are stored', async () => {
  await withApi(async ({ database, cookie, send }) => {
    const stored = JSON.stringify([
      database.prepare('SELECT * FROM accounts').all(),
      database.prepare('SELECT * FROM sessions').all(),
    ])
    assert.ok(!stored.includes(password))
    assert.ok(!stored.includes(cookie.split('=')[1]))

    database.exec("UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z'")
    assert.equal((await send('GET', '/api/pantry')).status, 401)
  })
})

test('a new password ends every session', async () => {
  await withApi(async ({ database, send }) => {
    const { accounts } = new KitchenDatabase(database)
    assert.equal(await accounts.setPassword({ email: 'nobody@example.com', password }), false)
    assert.equal(await accounts.setPassword({ email: 'cook@example.com', password: 'another long one' }), true)
    assert.equal((await send('GET', '/api/pantry')).status, 401)
    assert.equal((await send('POST', '/api/session', { email: 'cook@example.com', password })).status, 403)
    assert.equal((await send('POST', '/api/session', { email: 'cook@example.com', password: 'another long one' })).status, 200)
  })
})

test('the first account takes over everything saved before accounts existed', async () => {
  const database = new DatabaseSync(':memory:')
  runMigrations(database, defaultMigrations.slice(0, 6))
  database.exec(`
    INSERT INTO pantry_items (id, name, amount, category, use_by, created_at, updated_at)
    VALUES ('old-1', 'Rice', '1 kg', 'Pantry', NULL, '2026-01-01', '2026-01-01');
    INSERT INTO pantry_history (item_id, name, amount, category, use_by, outcome, recorded_at)
    VALUES ('eaten-1', 'Milk', '1 l', 'Dairy', NULL, 'consumed', '2026-01-01');
    INSERT INTO kitchen_equipment (name, enabled) VALUES ('Oven', 1), ('Blender', 0);
    INSERT INTO reminder_settings (id, lead_days) VALUES (1, 7);
    INSERT INTO favorite_recipes (recipe_id, saved_at) VALUES ('tomato-toast', '2026-01-01');
    INSERT INTO shopping_items (id, name, unit, quantity, created_at) VALUES ('buy-1', 'Spinach', 'g', 150, '2026-01-01');
    INSERT INTO shopping_item_recipes (item_id, recipe_id, recipe_name) VALUES ('buy-1', 'green-goddess-bowl', 'Green goddess bowl');
  `)

  await withApi(async ({ send, signUp }) => {
    assert.deepEqual((await send('GET', '/api/pantry')).body.items.map((item: { id: string }) => item.id), ['old-1'])
    assert.equal((await send('GET', '/api/history')).body.history.length, 1)
    assert.deepEqual(
      (await send('GET', '/api/equipment')).body.equipment.filter((tool: { enabled: boolean }) => tool.enabled),
      [{ name: 'Oven', enabled: true }],
    )
    assert.equal((await send('GET', '/api/reminder-settings')).body.settings.leadDays, 7)
    assert.equal((await send('GET', '/api/favorites')).body.favorites[0].recipeId, 'tomato-toast')
    assert.deepEqual((await send('GET', '/api/shopping-list')).body.items[0].recipes, ['Green goddess bowl'])

    const other = await signUp('second@example.com')
    assert.deepEqual((await other.send('GET', '/api/pantry')).body.items, [])
  }, database)
})
