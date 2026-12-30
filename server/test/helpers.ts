import { DatabaseSync } from 'node:sqlite'
import { createApiServer } from '../src/api.js'
import { PantryStore } from '../src/store.js'

export type TestApi = {
  database: DatabaseSync
  store: PantryStore
  send: (method: string, path: string, body?: unknown) => Promise<{ status: number; body: any }>
}

/** Runs a test against a real API server on a random port, then cleans up. */
export async function withApi(
  run: (api: TestApi) => Promise<void>,
  database = new DatabaseSync(':memory:'),
): Promise<void> {
  const store = new PantryStore(database)
  const server = createApiServer(store)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test API did not bind to a TCP port')

  try {
    await run({
      database,
      store,
      async send(method, path, body) {
        const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
          method,
          headers: body === undefined ? {} : { 'content-type': 'application/json' },
          body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        })
        const text = await response.text()
        return { status: response.status, body: text ? JSON.parse(text) : undefined }
      },
    })
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    database.close()
  }
}
