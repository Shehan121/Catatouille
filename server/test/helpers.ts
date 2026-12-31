import { DatabaseSync } from 'node:sqlite'
import { createApiServer, type ApiOptions } from '../src/api.js'
import { KitchenDatabase } from '../src/kitchenDatabase.js'
import type { PantryStore } from '../src/store.js'

type Send = (method: string, path: string, body?: unknown) => Promise<{ status: number; body: any }>

export type TestApi = {
  baseUrl: string
  database: DatabaseSync
  /** The household of the account that `send` is signed in to. */
  store: PantryStore
  cookie: string
  send: Send
  /** Creates another account with its own household. */
  signUp: (email: string) => Promise<{ cookie: string; send: Send }>
}

export const password = 'correct horse battery'

/** The household that owns everything saved before the first account was created. */
export function openFirstHousehold(database: DatabaseSync): PantryStore {
  const kitchen = new KitchenDatabase(database)
  return kitchen.forHousehold(String(database.prepare('SELECT id FROM households').get()?.id))
}

/** Runs a test against a real API server on a random port, then cleans up. */
export async function withApi(
  run: (api: TestApi) => Promise<void>,
  database = new DatabaseSync(':memory:'),
  options: ApiOptions = {},
): Promise<void> {
  const store = openFirstHousehold(database)
  const server = createApiServer(new KitchenDatabase(database), options)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test API did not bind to a TCP port')
  const baseUrl = `http://127.0.0.1:${address.port}`

  function createSend(cookie: string): Send {
    return async (method, path, body) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      })
      const text = await response.text()
      return { status: response.status, body: text ? JSON.parse(text) : undefined }
    }
  }

  async function signUp(email: string) {
    const response = await fetch(`${baseUrl}/api/accounts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (response.status !== 201) throw new Error(`Test account was not created: ${await response.text()}`)
    const cookie = response.headers.getSetCookie()[0].split(';', 1)[0]
    return { cookie, send: createSend(cookie) }
  }

  try {
    const { cookie, send } = await signUp('cook@example.com')
    await run({ baseUrl, database, store, cookie, send, signUp })
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    database.close()
  }
}
