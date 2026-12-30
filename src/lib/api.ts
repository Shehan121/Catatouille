import type {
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
  RecipeSuggestion,
} from '../types'

export type FieldIssue = { field: string; message: string }

type ErrorBody = {
  error?: unknown
  issues?: FieldIssue[]
  duplicates?: ImportDuplicate[]
}

export class ApiError extends Error {
  readonly status: number
  readonly issues: FieldIssue[]
  readonly duplicates: ImportDuplicate[]

  constructor(message: string, status: number, body: ErrorBody = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.issues = body.issues ?? []
    this.duplicates = body.duplicates ?? []
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  const response = await fetch(path, { ...init, headers })
  if (!response.ok) {
    const body = await response.text()
    let message = `Request failed with status ${response.status}`
    let details: ErrorBody = {}
    if (body) {
      try {
        const parsed = JSON.parse(body) as ErrorBody
        details = parsed
        if (typeof parsed.error === 'string') message = parsed.error
      } catch (error: unknown) {
        if (!(error instanceof SyntaxError)) throw error
      }
    }
    throw new ApiError(message, response.status, details)
  }

  if (response.status === 204) return undefined as T
  return await response.json() as T
}

export const pantryApi = {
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

  async listNotifications(): Promise<ExpiryNotification[]> {
    const result = await request<{ notifications: ExpiryNotification[] }>('/api/notifications')
    return result.notifications
  },

  async listRecipes(): Promise<RecipeSuggestion[]> {
    const result = await request<{ recipes: RecipeSuggestion[] }>('/api/recipes')
    return result.recipes
  },
}
