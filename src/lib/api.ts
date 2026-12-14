import type {
  EquipmentOption,
  ExpiryNotification,
  PantryItem,
  PantryItemDraft,
  RecipeSuggestion,
} from '../types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  const response = await fetch(path, { ...init, headers })
  if (!response.ok) {
    const body = await response.text()
    let message = `Request failed with status ${response.status}`
    if (body) {
      try {
        const parsed = JSON.parse(body) as { error?: unknown }
        if (typeof parsed.error === 'string') message = parsed.error
      } catch (error: unknown) {
        if (!(error instanceof SyntaxError)) throw error
      }
    }
    throw new Error(message)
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

  async listNotifications(): Promise<ExpiryNotification[]> {
    const result = await request<{ notifications: ExpiryNotification[] }>('/api/notifications')
    return result.notifications
  },

  async listNotificationFeed(): Promise<{ notifications: ExpiryNotification[]; today: string }> {
    return await request<{ notifications: ExpiryNotification[]; today: string }>('/api/notifications')
  },

  async listRecipes(): Promise<RecipeSuggestion[]> {
    const result = await request<{ recipes: RecipeSuggestion[] }>('/api/recipes')
    return result.recipes
  },
}
