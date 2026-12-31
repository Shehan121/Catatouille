import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Credentials } from './schemas.js'

export type Account = {
  id: string
  email: string
  householdId: string
}

export type SignInResult = { account: Account; token: string }

export const sessionDays = 90

/** OWASP's scrypt settings for 32 MB of memory, so a small home server can keep up. */
const cost = { N: 2 ** 15, r: 8, p: 3 }
const maxmem = 64 * 1024 * 1024
const keyLength = 32

function deriveKey(password: string, salt: Buffer, options: typeof cost): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Normalized, because the same accented letter can be typed as different code points.
    scrypt(password.normalize('NFKC'), salt, keyLength, { ...options, maxmem }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

/** The settings are stored with the hash, so they can be raised later. */
async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await deriveKey(password, salt, cost)
  return ['scrypt', cost.N, cost.r, cost.p, salt.toString('base64'), key.toString('base64')].join('$')
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !key) throw new Error('Unexpected password hash in database')
  const expected = Buffer.from(key, 'base64')
  const actual = await deriveKey(password, Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) })
  return timingSafeEqual(actual, expected)
}

/** Only this is stored, so a copied database file holds no usable sessions. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function mapAccount(row: Record<string, unknown>): Account {
  const { id, email, householdId } = row
  if (typeof id !== 'string' || typeof email !== 'string' || typeof householdId !== 'string') {
    throw new Error('Unexpected value in account database row')
  }
  return { id, email, householdId }
}

export class AccountStore {
  private decoyHash: Promise<string> | undefined

  /** The tables come from migrations.ts, which KitchenDatabase runs first. */
  constructor(private readonly database: DatabaseSync) {}

  hasAccounts(): boolean {
    return this.database.prepare('SELECT 1 FROM accounts LIMIT 1').get() !== undefined
  }

  /**
   * Creates an account with a household of its own. The first account takes over the
   * household that holds everything saved before accounts existed.
   * Returns null when the email address already has an account.
   */
  async signUp({ email, password }: Credentials): Promise<SignInResult | null> {
    const passwordHash = await hashPassword(password)
    const now = new Date().toISOString()

    this.database.exec('BEGIN IMMEDIATE')
    try {
      if (this.database.prepare('SELECT 1 FROM accounts WHERE email = ?').get(email)) {
        this.database.exec('ROLLBACK')
        return null
      }
      const unclaimed = this.database
        .prepare('SELECT id FROM households WHERE id NOT IN (SELECT household_id FROM accounts) LIMIT 1')
        .get()
      const householdId = unclaimed ? String(unclaimed.id) : randomUUID()
      if (!unclaimed) {
        this.database.prepare('INSERT INTO households (id, created_at) VALUES (?, ?)').run(householdId, now)
      }
      const account = { id: randomUUID(), email, householdId }
      this.database
        .prepare('INSERT INTO accounts (id, household_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(account.id, householdId, email, passwordHash, now)
      const token = this.startSession(account.id)
      this.database.exec('COMMIT')
      return { account, token }
    } catch (error: unknown) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  /** Returns null for a wrong password and for an unknown email address alike. */
  async signIn({ email, password }: Credentials): Promise<SignInResult | null> {
    const row = this.database
      .prepare('SELECT id, email, household_id AS householdId, password_hash AS passwordHash FROM accounts WHERE email = ?')
      .get(email)
    // Checking a decoy takes as long as a real check, so timing does not reveal who has an account.
    this.decoyHash ??= hashPassword(randomUUID())
    const matches = await verifyPassword(password, row ? String(row.passwordHash) : await this.decoyHash)
    if (!row || !matches) return null

    const account = mapAccount(row)
    return { account, token: this.startSession(account.id) }
  }

  findBySession(token: string): Account | null {
    const row = this.database
      .prepare(`
        SELECT accounts.id, email, household_id AS householdId
        FROM sessions JOIN accounts ON accounts.id = account_id
        WHERE token_hash = ? AND expires_at > ?
      `)
      .get(hashToken(token), new Date().toISOString())
    return row ? mapAccount(row) : null
  }

  signOut(token: string): void {
    this.database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
  }

  /** Also signs the account out everywhere. Returns false when there is no such account. */
  async setPassword({ email, password }: Credentials): Promise<boolean> {
    const passwordHash = await hashPassword(password)
    const changed = this.database
      .prepare('UPDATE accounts SET password_hash = ? WHERE email = ?')
      .run(passwordHash, email).changes === 1
    this.database
      .prepare('DELETE FROM sessions WHERE account_id = (SELECT id FROM accounts WHERE email = ?)')
      .run(email)
    return changed
  }

  private startSession(accountId: string): string {
    const now = new Date()
    const expiresAt = new Date(now.getTime() + sessionDays * 86_400_000)
    const token = randomBytes(32).toString('base64url')
    this.database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString())
    this.database
      .prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
      .run(hashToken(token), accountId, expiresAt.toISOString())
    return token
  }
}
