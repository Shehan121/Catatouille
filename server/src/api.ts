import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { ZodError } from 'zod'
import { findRecipeTemplate } from './catalog.js'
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
  pantryExportFormat,
  pantryExportVersion,
  pantryImportSchema,
  recordOutcomeSchema,
  updateEquipmentSchema,
  updatePantryItemSchema,
  updateReminderSettingsSchema,
  updateShoppingItemSchema,
} from './schemas.js'
import { duplicateModes, PantryStore } from './store.js'

const maxBodyBytes = 16_384
const maxBulkBytes = 1024 * 1024
const maxImportBytes = 2 * 1024 * 1024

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

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  store: PantryStore,
): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://localhost')

  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, { status: 'ok' })
    return
  }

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

export function createApiServer(store: PantryStore): Server {
  return createServer((request, response) => {
    void handleRequest(request, response, store).catch((error: unknown) => {
      if (error instanceof RequestError) {
        sendJson(response, error.statusCode, { error: error.message })
        return
      }

      console.error('Unhandled API request error', error)
      sendJson(response, 500, { error: 'Internal server error' })
    })
  })
}
