import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { ZodError } from 'zod'
import { sessionDays, type Account, type SignInResult } from './accounts.js'
import { AttemptLimiter } from './attempts.js'
import { findRecipeTemplate } from './catalog.js'
import type { KitchenDatabase } from './kitchenDatabase.js'
import {
  getCalendarToday,
  getExpiryNotifications,
  getMissingIngredients,
  getRecipeDetail,
  getRecipeSuggestions,
  getSavedRecipes,
} from './services.js'
import {
  addRecipeToShoppingListSchema,
  bulkPantrySchema,
  createPantryItemSchema,
  credentialsSchema,
  newCredentialsSchema,
  pantryExportFormat,
  pantryExportVersion,
  pantryImportSchema,
  recordOutcomeSchema,
  updateEquipmentSchema,
  updatePantryItemSchema,
  updateReminderSettingsSchema,
  updateShoppingItemSchema,
} from './schemas.js'
import { duplicateModes } from './store.js'

const maxBodyBytes = 16_384
const maxBulkBytes = 1024 * 1024
const maxImportBytes = 2 * 1024 * 1024

const sessionCookie = 'catatouille_session'

export type ApiOptions = {
  /** The first account can always be created, or nobody could sign in. */
  isSignUpOpen?: boolean
  /** Set this when browsers use https but the API cannot tell, see docs/accounts.md. */
  hasSecureCookies?: boolean
}

type ApiContext = Required<ApiOptions> & {
  kitchen: KitchenDatabase
  signInAttempts: AttemptLimiter
  signUpAttempts: AttemptLimiter
}

class RequestError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message)
  }
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  value: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(statusCode, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    ...headers,
  })
  response.end(JSON.stringify(value))
}

function sendValidationError(response: ServerResponse, error: ZodError, message: string): void {
  sendJson(response, 400, {
    error: message,
    issues: error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    })),
  })
}

async function readJsonBody(
  request: IncomingMessage,
  maxBytes = maxBodyBytes,
): Promise<unknown> {
  const contentType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new RequestError('Content-Type must be application/json', 415)
  }

  const chunks: Buffer[] = []
  let bodySize = 0

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bodySize += buffer.length
    // Keep draining without storing: leaving the loop early would destroy the
    // socket before the client could read the 413 response.
    if (bodySize > maxBytes) chunks.length = 0
    else chunks.push(buffer)
  }
  if (bodySize > maxBytes) throw new RequestError('Request body is too large', 413)

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    throw new RequestError('Request body must contain valid JSON', 400)
  }
}

function decodeItemId(encodedId: string, label = 'Pantry item'): string {
  try {
    return decodeURIComponent(encodedId)
  } catch (error: unknown) {
    if (error instanceof URIError) {
      throw new RequestError(`${label} id is invalid`, 400)
    }
    throw error
  }
}

function readSessionToken(request: IncomingMessage): string | null {
  for (const cookie of (request.headers.cookie ?? '').split(';')) {
    const [name, value] = cookie.trim().split('=', 2)
    if (name === sessionCookie && value) return value
  }
  return null
}

/**
 * SameSite=Strict keeps the cookie off requests started by other sites, and HttpOnly
 * keeps it away from scripts.
 */
function createSessionCookie(request: IncomingMessage, context: ApiContext, token: string | null): string {
  const isSecure = context.hasSecureCookies || request.headers['x-forwarded-proto'] === 'https'
  const lifetime = token === null ? 0 : sessionDays * 86_400
  return `${sessionCookie}=${token ?? ''}; Path=/; Max-Age=${lifetime}; HttpOnly; SameSite=Strict${isSecure ? '; Secure' : ''}`
}

/** Returns true when the request was about signing in, up or out, and has been answered. */
async function handleAccountRequest(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  context: ApiContext,
): Promise<boolean> {
  const { accounts } = context.kitchen
  const token = readSessionToken(request)

  function sendSignedIn(statusCode: number, result: SignInResult) {
    // The previous session of this browser is replaced, not left behind.
    if (token) accounts.signOut(token)
    sendJson(response, statusCode, { account: { email: result.account.email } }, {
      'set-cookie': createSessionCookie(request, context, result.token),
    })
  }

  if (pathname === '/api/session' && request.method === 'GET') {
    const account = token ? accounts.findBySession(token) : null
    const hasAccounts = accounts.hasAccounts()
    sendJson(response, 200, {
      account: account && { email: account.email },
      isSignUpOpen: context.isSignUpOpen || !hasAccounts,
      isFirstAccount: !hasAccounts,
    })
    return true
  }

  if (pathname === '/api/session' && request.method === 'POST') {
    const result = credentialsSchema.safeParse(await readJsonBody(request))
    if (!result.success) {
      sendValidationError(response, result.error, 'Enter your email address and password')
      return true
    }
    if (!context.signInAttempts.tryAttempt(result.data.email)) {
      throw new RequestError('Too many attempts for this email address. Try again in 15 minutes', 429)
    }

    const signedIn = await accounts.signIn(result.data)
    // Not 401, which tells the app that its session has ended.
    if (!signedIn) throw new RequestError('The email address or password is not right', 403)
    context.signInAttempts.clear(result.data.email)
    sendSignedIn(200, signedIn)
    return true
  }

  if (pathname === '/api/session' && request.method === 'DELETE') {
    if (token) accounts.signOut(token)
    response.writeHead(204, { 'set-cookie': createSessionCookie(request, context, null) })
    response.end()
    return true
  }

  if (pathname === '/api/accounts' && request.method === 'POST') {
    const result = newCredentialsSchema.safeParse(await readJsonBody(request))
    if (!context.isSignUpOpen && accounts.hasAccounts()) {
      throw new RequestError('New accounts are switched off on this server', 403)
    }
    if (!result.success) {
      sendValidationError(response, result.error, 'Your account was not created')
      return true
    }
    if (!context.signUpAttempts.tryAttempt('all')) {
      throw new RequestError('Too many new accounts. Try again in 15 minutes', 429)
    }

    const signedUp = await accounts.signUp(result.data)
    if (!signedUp) throw new RequestError('This email address already has an account', 409)
    sendSignedIn(201, signedUp)
    return true
  }

  return false
}

function authenticate(request: IncomingMessage, kitchen: KitchenDatabase): Account {
  const token = readSessionToken(request)
  const account = token ? kitchen.accounts.findBySession(token) : null
  if (!account) throw new RequestError('Sign in to continue', 401)
  return account
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  context: ApiContext,
): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://localhost')

  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, { status: 'ok' })
    return
  }

  if (await handleAccountRequest(request, response, url.pathname, context)) return

  // Every route below needs an account and only sees that account's household.
  const store = context.kitchen.forHousehold(authenticate(request, context.kitchen).householdId)

  if (url.pathname === '/api/pantry' && request.method === 'GET') {
    sendJson(response, 200, { items: store.list() })
    return
  }

  if (url.pathname === '/api/pantry' && request.method === 'POST') {
    const body = await readJsonBody(request)
    const result = createPantryItemSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid pantry item')
      return
    }

    const item = store.create(result.data)
    sendJson(response, 201, { item }, { location: `/api/pantry/${item.id}` })
    return
  }

  if (url.pathname === '/api/pantry/bulk' && request.method === 'POST') {
    const body = await readJsonBody(request, maxBulkBytes)
    const result = bulkPantrySchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid bulk change. Nothing was changed')
      return
    }

    sendJson(response, 200, store.applyToMany(result.data))
    return
  }

  if (url.pathname === '/api/equipment' && request.method === 'GET') {
    sendJson(response, 200, { equipment: store.listEquipment() })
    return
  }

  if (url.pathname === '/api/equipment' && request.method === 'PUT') {
    const body = await readJsonBody(request)
    const result = updateEquipmentSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid equipment settings')
      return
    }

    sendJson(response, 200, { equipment: store.setEquipment(result.data.equipment) })
    return
  }

  if (url.pathname === '/api/history' && request.method === 'GET') {
    sendJson(response, 200, { history: store.listHistory() })
    return
  }

  if (url.pathname === '/api/export' && request.method === 'GET') {
    const exportedAt = new Date().toISOString()
    sendJson(response, 200, {
      format: pantryExportFormat,
      version: pantryExportVersion,
      exportedAt,
      items: store.list().map(({ name, amount, category, useBy }) => ({
        name,
        amount,
        category,
        useBy,
      })),
      equipment: store.listEquipment().filter((tool) => tool.enabled).map((tool) => tool.name),
    }, {
      'content-disposition': `attachment; filename="catatouille-pantry-${exportedAt.slice(0, 10)}.json"`,
    })
    return
  }

  if (url.pathname === '/api/import' && request.method === 'POST') {
    const requestedMode = url.searchParams.get('duplicates') ?? 'report'
    const mode = duplicateModes.find((option) => option === requestedMode)
    if (!mode) throw new RequestError('duplicates must be report, skip or keep', 400)

    const body = await readJsonBody(request, maxImportBytes)
    const result = pantryImportSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'The file has invalid entries. Nothing was imported')
      return
    }

    const outcome = store.importPantry(result.data, mode)
    if (outcome.status === 'duplicates') {
      sendJson(response, 409, {
        error: 'The file contains duplicate items. Nothing was imported',
        duplicates: outcome.duplicates,
      })
      return
    }
    sendJson(response, 200, {
      importedCount: outcome.importedCount,
      skippedCount: outcome.skippedCount,
    })
    return
  }

  if (url.pathname === '/api/notifications' && request.method === 'GET') {
    const { leadDays } = store.getReminderSettings()
    const today = getCalendarToday()
    sendJson(response, 200, {
      notifications: getExpiryNotifications(store.list(), today, leadDays),
      today,
    })
    return
  }

  if (url.pathname === '/api/reminder-settings' && request.method === 'GET') {
    sendJson(response, 200, { settings: store.getReminderSettings() })
    return
  }

  if (url.pathname === '/api/reminder-settings' && request.method === 'PUT') {
    const body = await readJsonBody(request)
    const result = updateReminderSettingsSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid reminder settings')
      return
    }

    sendJson(response, 200, { settings: store.setReminderSettings(result.data) })
    return
  }

  if (url.pathname === '/api/recipes' && request.method === 'GET') {
    const today = getCalendarToday()
    const equipment = store.listEquipment().filter((tool) => tool.enabled).map((tool) => tool.name)
    sendJson(response, 200, {
      recipes: getRecipeSuggestions(store.list(), equipment, today),
    })
    return
  }

  const recipeMatch = url.pathname.match(/^\/api\/recipes\/([^/]+)$/)
  if (recipeMatch && request.method === 'GET') {
    const recipe = findRecipeTemplate(decodeItemId(recipeMatch[1], 'Recipe'))
    if (!recipe) {
      sendJson(response, 404, { error: 'Recipe not found' })
      return
    }

    sendJson(response, 200, { recipe: getRecipeDetail(recipe, store.list()) })
    return
  }

  if (url.pathname === '/api/favorites' && request.method === 'GET') {
    sendJson(response, 200, { favorites: getSavedRecipes(store.listFavorites()) })
    return
  }

  const favoriteMatch = url.pathname.match(/^\/api\/favorites\/([^/]+)$/)
  if (favoriteMatch && request.method === 'PUT') {
    const recipeId = decodeItemId(favoriteMatch[1])
    if (!findRecipeTemplate(recipeId)) {
      sendJson(response, 404, { error: 'Recipe not found' })
      return
    }

    sendJson(response, 200, { favorite: getSavedRecipes([store.saveFavorite(recipeId)])[0] })
    return
  }

  if (favoriteMatch && request.method === 'DELETE') {
    store.removeFavorite(decodeItemId(favoriteMatch[1]))
    response.writeHead(204)
    response.end()
    return
  }

  const outcomeMatch = url.pathname.match(/^\/api\/pantry\/([^/]+)\/outcome$/)
  if (outcomeMatch && request.method === 'POST') {
    const body = await readJsonBody(request)
    const result = recordOutcomeSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Outcome must be consumed or discarded')
      return
    }

    const recorded = store.recordOutcome(decodeItemId(outcomeMatch[1]), result.data.outcome)
    if (recorded.status === 'not-found') {
      sendJson(response, 404, { error: 'Pantry item not found' })
    } else if (recorded.status === 'conflict') {
      sendJson(response, 409, { error: `This item was already recorded as ${recorded.entry.outcome}` })
    } else {
      sendJson(response, recorded.status === 'recorded' ? 201 : 200, { entry: recorded.entry })
    }
    return
  }

  if (url.pathname === '/api/shopping-list' && request.method === 'GET') {
    sendJson(response, 200, { items: store.shoppingList.list() })
    return
  }

  if (url.pathname === '/api/shopping-list/recipes' && request.method === 'POST') {
    const body = await readJsonBody(request)
    const result = addRecipeToShoppingListSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid shopping list request')
      return
    }

    const recipe = findRecipeTemplate(result.data.recipeId)
    if (!recipe) {
      sendJson(response, 404, { error: 'Recipe not found' })
      return
    }
    // Compared with the pantry now, not with what the page showed when it loaded.
    const needs = getMissingIngredients(recipe, store.list(), result.data.servings)
    const summary = store.shoppingList.addRecipe(recipe, needs)
    sendJson(response, 200, { items: store.shoppingList.list(), summary })
    return
  }

  const shoppingMatch = url.pathname.match(/^\/api\/shopping-list\/([^/]+)$/)
  if (shoppingMatch && request.method === 'PATCH') {
    const body = await readJsonBody(request)
    const result = updateShoppingItemSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid shopping list item')
      return
    }

    const id = decodeItemId(shoppingMatch[1], 'Shopping list item')
    if (!store.shoppingList.setPurchased(id, result.data.purchased)) {
      sendJson(response, 404, { error: 'Shopping list item not found' })
      return
    }
    sendJson(response, 200, { items: store.shoppingList.list() })
    return
  }

  if (shoppingMatch && request.method === 'DELETE') {
    if (!store.shoppingList.delete(decodeItemId(shoppingMatch[1], 'Shopping list item'))) {
      sendJson(response, 404, { error: 'Shopping list item not found' })
      return
    }
    response.writeHead(204)
    response.end()
    return
  }

  const itemMatch = url.pathname.match(/^\/api\/pantry\/([^/]+)$/)
  if (itemMatch && request.method === 'PATCH') {
    const body = await readJsonBody(request)
    const result = updatePantryItemSchema.safeParse(body)
    if (!result.success) {
      sendValidationError(response, result.error, 'Invalid pantry item')
      return
    }

    const item = store.update(decodeItemId(itemMatch[1]), result.data)
    if (!item) {
      sendJson(response, 404, { error: 'Pantry item not found' })
      return
    }
    sendJson(response, 200, { item })
    return
  }

  if (itemMatch && request.method === 'DELETE') {
    const deleted = store.delete(decodeItemId(itemMatch[1]))
    if (!deleted) {
      sendJson(response, 404, { error: 'Pantry item not found' })
      return
    }
    response.writeHead(204)
    response.end()
    return
  }

  sendJson(response, 404, { error: 'Route not found' })
}

export function createApiServer(
  kitchen: KitchenDatabase,
  { isSignUpOpen = true, hasSecureCookies = false }: ApiOptions = {},
): Server {
  const context: ApiContext = {
    kitchen,
    isSignUpOpen,
    hasSecureCookies,
    signInAttempts: new AttemptLimiter(10),
    signUpAttempts: new AttemptLimiter(20),
  }
  return createServer((request, response) => {
    void handleRequest(request, response, context).catch((error: unknown) => {
      if (error instanceof RequestError) {
        sendJson(response, error.statusCode, { error: error.message })
        return
      }

      console.error('Unhandled API request error', error)
      sendJson(response, 500, { error: 'Internal server error' })
    })
  })
}
