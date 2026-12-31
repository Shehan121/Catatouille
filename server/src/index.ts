import { existsSync, mkdirSync, renameSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { createApiServer } from './api.js'
import { databasePath } from './databasePath.js'
import { KitchenDatabase } from './kitchenDatabase.js'

const host = process.env.API_HOST ?? '127.0.0.1'
const port = Number(process.env.API_PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('API_PORT must be an integer between 1 and 65535')
}

mkdirSync(dirname(databasePath), { recursive: true })

const legacyDatabasePath = resolve('data/catatoile.sqlite')
if (process.env.DATABASE_PATH === undefined
  && !existsSync(databasePath)
  && existsSync(legacyDatabasePath)) {
  renameSync(legacyDatabasePath, databasePath)
}

const signUp = process.env.CATATOUILLE_SIGN_UP ?? 'open'
if (signUp !== 'open' && signUp !== 'closed') {
  throw new Error('CATATOUILLE_SIGN_UP must be open or closed')
}

const database = new DatabaseSync(databasePath)
const server = createApiServer(new KitchenDatabase(database), {
  isSignUpOpen: signUp === 'open',
  hasSecureCookies: process.env.CATATOUILLE_SECURE_COOKIES === 'true',
})

server.on('error', (error: Error) => {
  console.error('Unable to start pantry API', error)
  database.close()
  process.exitCode = 1
})

server.listen(port, host, () => {
  console.log(`Catatouille API listening at http://${host}:${port}`)
})

let isShuttingDown = false
function shutdown(): void {
  if (isShuttingDown) return
  isShuttingDown = true

  server.close((error) => {
    database.close()
    if (error) {
      console.error('Unable to stop pantry API cleanly', error)
      process.exitCode = 1
    }
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
