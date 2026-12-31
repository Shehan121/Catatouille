import { DatabaseSync } from 'node:sqlite'
import { createApiServer } from '../src/api.js'
import { KitchenDatabase } from '../src/kitchenDatabase.js'

const host = process.env.API_HOST ?? '127.0.0.1'
const port = Number(process.env.API_PORT ?? 3301)
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('API_PORT must be an integer between 1 and 65535')
}

const database = new DatabaseSync(':memory:')
const server = createApiServer(new KitchenDatabase(database))

server.on('error', (error: Error) => {
  console.error('Unable to start e2e API', error)
  database.close()
  process.exitCode = 1
})

server.listen(port, host, () => {
  console.log(`E2E API listening at http://${host}:${port}`)
})

let isShuttingDown = false
function shutdown(): void {
  if (isShuttingDown) return
  isShuttingDown = true

  server.close((error) => {
    database.close()
    if (error) {
      console.error('Unable to stop e2e API cleanly', error)
      process.exitCode = 1
    }
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
