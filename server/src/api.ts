import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { ZodError } from 'zod'
import { findRecipeTemplate } from './catalog.js'
import { getExpiryNotifications, getRecipeSuggestions, getSavedRecipes } from './services.js'
import {
  createPantryItemSchema,
  updateEquipmentSchema,
  updatePantryItemSchema,
} from './schemas.js'
import { PantryStore } from './store.js'

const maxBodyBytes = 16_384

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

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const contentType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new RequestError('Content-Type must be application/json', 415)
  }

  const chunks: Buffer[] = []
  let bodySize = 0

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bodySize += buffer.length
    if (bodySize > maxBodyBytes) {
      throw new RequestError('Request body is too large', 413)
    }
    chunks.push(buffer)
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    throw new RequestError('Request body must contain valid JSON', 400)
  }
}

function decodeItemId(encodedId: string): string {
  try {
    return decodeURIComponent(encodedId)
  } catch (error: unknown) {
    if (error instanceof URIError) {
      throw new RequestError('Pantry item id is invalid', 400)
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

  if (url.pathname === '/api/notifications' && request.method === 'GET') {
    sendJson(response, 200, { notifications: getExpiryNotifications(store.list()) })
    return
  }

  if (url.pathname === '/api/recipes' && request.method === 'GET') {
    const equipment = store.listEquipment().filter((tool) => tool.enabled).map((tool) => tool.name)
    sendJson(response, 200, {
      recipes: getRecipeSuggestions(store.list(), equipment),
    })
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
