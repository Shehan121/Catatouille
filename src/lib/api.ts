import type {
  AddRecipeSummary,
  BulkRequest,
  BulkResult,
  DuplicateMode,
  EquipmentOption,
  ExpiryNotification,
  HistoryEntry,
  ImportDuplicate,
  ImportSummary,
  PantryExport,
  PantryItem,
  PantryItemDraft,
  PantryOutcome,
  RecipeDetail,
  RecipeSuggestion,
  ReminderSettings,
  SavedRecipe,
  Session,
  ShoppingItem,
} from '../types'

export type FieldIssue = { field: string; message: string }

type ErrorBody = {
  error?: unknown
  issues?: FieldIssue[]
  duplicates?: ImportDuplicate[]
}

/**
 * connection: no usable answer from the API, so the outcome is unknown.
 * validation: the API refused the request, so nothing was changed.
 * server: the API failed while handling the request.
 */
export type ApiErrorKind = 'connection' | 'validation' | 'server'

const requestTimeoutMs = 15_000
const connectionMessage =
  'Can’t reach the pantry server. Check that it is running and that you are connected, then try again.'

const offlineMessage = 'You are offline, so nothing was sent. Connect and try again.'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  readonly issues: FieldIssue[]
  readonly duplicates: ImportDuplicate[]

  constructor(kind: ApiErrorKind, message: string, status = 0, body: ErrorBody = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.issues = body.issues ?? []
    this.duplicates = body.duplicates ?? []
  }
}

const sessionEndedListeners = new Set<() => void>()

/** Calls back when the server no longer accepts this browser's session. */
export function onSessionEnded(listener: () => void): () => void {
  sessionEndedListeners.add(listener)
  return () => sessionEndedListeners.delete(listener)
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function toResponseError(status: number, text: string): ApiError {
  const parsed = parseJson(text)
  const body: ErrorBody = typeof parsed === 'object' && parsed !== null ? parsed : {}

  if (status >= 500) {
    // The API always explains itself in JSON. Anything else comes from a proxy
    // that could not reach it.
    return typeof body.error === 'string'
      ? new ApiError('server', 'The pantry server ran into a problem. Try again in a moment.', status, body)
      : new ApiError('connection', connectionMessage, status)
  }
  if (typeof body.error === 'string') return new ApiError('validation', body.error, status, body)
  if (status === 413) return new ApiError('validation', 'That is too large for the pantry server to accept.', status)
  return new ApiError('validation', `The pantry server refused the request (status ${status}).`, status)
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = requestTimeoutMs): Promise<T> {
  // Certain to fail, and unlike a lost answer it is also certain that nothing changed.
  if (init?.method && !navigator.onLine) throw new ApiError('connection', offlineMessage)

  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  let response: Response
  let text: string
  try {
    response = await fetch(path, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) })
    text = await response.text()
  } catch {
    throw new ApiError('connection', connectionMessage)
  }

  if (response.status === 401) sessionEndedListeners.forEach((listener) => listener())
  if (!response.ok) throw toResponseError(response.status, text)
  if (response.status === 204) return undefined as T

  const body = parseJson(text)
  if (body === undefined) {
    throw new ApiError('server', 'The pantry server sent an unexpected answer. Try again in a moment.', response.status)
  }
  return body as T
}

export const pantryApi = {
  async getSession(timeoutMs?: number): Promise<Session> {
    return await request<Session>('/api/session', undefined, timeoutMs)
  },

  async signIn(email: string, password: string): Promise<{ email: string }> {
    const result = await request<{ account: { email: string } }>('/api/session', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    return result.account
  },

  async signUp(email: string, password: string): Promise<{ email: string }> {
    const result = await request<{ account: { email: string } }>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    return result.account
  },

  async signOut(): Promise<void> {
    await request<void>('/api/session', { method: 'DELETE' })
  },

  async listPantry(): Promise<PantryItem[]> {
    const result = await request<{ items: PantryItem[] }>('/api/pantry')
    return result.items
  },

  async createPantryItem(input: PantryItemDraft): Promise<PantryItem> {
    const result = await request<{ item: PantryItem }>('/api/pantry', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return result.item
  },

  async updatePantryItem(id: string, input: PantryItemDraft): Promise<PantryItem> {
    const result = await request<{ item: PantryItem }>(`/api/pantry/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    })
    return result.item
  },

  async deletePantryItem(id: string): Promise<void> {
    await request<void>(`/api/pantry/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async recordOutcome(id: string, outcome: PantryOutcome): Promise<HistoryEntry> {
    const result = await request<{ entry: HistoryEntry }>(
      `/api/pantry/${encodeURIComponent(id)}/outcome`,
      { method: 'POST', body: JSON.stringify({ outcome }) },
    )
    return result.entry
  },

  async changeManyItems(change: BulkRequest): Promise<BulkResult> {
    return await request<BulkResult>('/api/pantry/bulk', {
      method: 'POST',
      body: JSON.stringify(change),
    })
  },

  async listHistory(): Promise<HistoryEntry[]> {
    const result = await request<{ history: HistoryEntry[] }>('/api/history')
    return result.history
  },

  async listEquipment(): Promise<EquipmentOption[]> {
    const result = await request<{ equipment: EquipmentOption[] }>('/api/equipment')
    return result.equipment
  },

  async saveEquipment(equipment: string[]): Promise<EquipmentOption[]> {
    const result = await request<{ equipment: EquipmentOption[] }>('/api/equipment', {
      method: 'PUT',
      body: JSON.stringify({ equipment }),
    })
    return result.equipment
  },

  async exportPantry(): Promise<PantryExport> {
    return await request<PantryExport>('/api/export')
  },

  async importPantry(fileText: string, duplicates: DuplicateMode): Promise<ImportSummary> {
    return await request<ImportSummary>(`/api/import?duplicates=${duplicates}`, {
      method: 'POST',
      body: fileText,
    })
  },

  async listNotificationFeed(): Promise<{ notifications: ExpiryNotification[]; today: string }> {
    return await request<{ notifications: ExpiryNotification[]; today: string }>('/api/notifications')
  },

  async getReminderSettings(): Promise<ReminderSettings> {
    const result = await request<{ settings: ReminderSettings }>('/api/reminder-settings')
    return result.settings
  },

  async saveReminderSettings(settings: ReminderSettings): Promise<ReminderSettings> {
    const result = await request<{ settings: ReminderSettings }>('/api/reminder-settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    })
    return result.settings
  },

  async listShoppingItems(): Promise<ShoppingItem[]> {
    const result = await request<{ items: ShoppingItem[] }>('/api/shopping-list')
    return result.items
  },

  async addRecipeToShoppingList(
    recipeId: string,
    servings?: number,
  ): Promise<{ items: ShoppingItem[]; summary: AddRecipeSummary }> {
    return request('/api/shopping-list/recipes', {
      method: 'POST',
      body: JSON.stringify({ recipeId, servings }),
    })
  },

  async setShoppingItemPurchased(id: string, purchased: boolean): Promise<ShoppingItem[]> {
    const result = await request<{ items: ShoppingItem[] }>(
      `/api/shopping-list/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ purchased }) },
    )
    return result.items
  },

  async deleteShoppingItem(id: string): Promise<void> {
    await request<void>(`/api/shopping-list/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async listRecipes(): Promise<RecipeSuggestion[]> {
    const result = await request<{ recipes: RecipeSuggestion[] }>('/api/recipes')
    return result.recipes
  },

  async getRecipe(id: string): Promise<RecipeDetail> {
    const result = await request<{ recipe: RecipeDetail }>(`/api/recipes/${encodeURIComponent(id)}`)
    return result.recipe
  },

  async listFavorites(): Promise<SavedRecipe[]> {
    const result = await request<{ favorites: SavedRecipe[] }>('/api/favorites')
    return result.favorites
  },

  async saveFavorite(recipeId: string): Promise<SavedRecipe> {
    const result = await request<{ favorite: SavedRecipe }>(
      `/api/favorites/${encodeURIComponent(recipeId)}`,
      { method: 'PUT' },
    )
    return result.favorite
  },

  async removeFavorite(recipeId: string): Promise<void> {
    await request<void>(`/api/favorites/${encodeURIComponent(recipeId)}`, { method: 'DELETE' })
  },
}
