import type { DatabaseSync } from 'node:sqlite'
import { AccountStore } from './accounts.js'
import { runMigrations } from './migrations.js'
import { migrateLegacyCategories, PantryStore, type CategoryMigrationReport } from './store.js'

/** The whole database. Pantry data is only reachable through the household it belongs to. */
export class KitchenDatabase {
  readonly accounts: AccountStore
  readonly categoryMigrationReport: CategoryMigrationReport

  constructor(private readonly database: DatabaseSync) {
    runMigrations(database)
    this.categoryMigrationReport = migrateLegacyCategories(database)
    this.accounts = new AccountStore(database)
  }

  forHousehold(householdId: string): PantryStore {
    return new PantryStore(this.database, householdId)
  }
}
