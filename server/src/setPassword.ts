import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { DatabaseSync } from 'node:sqlite'
import { databasePath } from './databasePath.js'
import { KitchenDatabase } from './kitchenDatabase.js'
import { newCredentialsSchema } from './schemas.js'

/** Run on the server by whoever looks after it, because there is no email service to send reset links. */
async function main(): Promise<void> {
  if (!process.argv[2]) throw new Error('Usage: npm run account:set-password -- you@example.com')
  if (!existsSync(databasePath)) throw new Error(`There is no database at ${databasePath}`)

  const input = createInterface({ input: process.stdin, output: process.stdout })
  const password = await input.question('New password (shown while you type): ')
  input.close()

  const result = newCredentialsSchema.safeParse({ email: process.argv[2], password })
  if (!result.success) throw new Error(result.error.issues.map((issue) => issue.message).join('. '))

  const database = new DatabaseSync(databasePath)
  try {
    const changed = await new KitchenDatabase(database).accounts.setPassword(result.data)
    if (!changed) throw new Error(`There is no account for ${result.data.email}`)
    console.log('Password changed. Every device has to sign in again.')
  } finally {
    database.close()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
