import { resolve } from 'node:path'

export const databasePath = resolve(process.env.DATABASE_PATH ?? 'data/catatouille.sqlite')
