import type { PantryCategory } from './lib/categories'

export type PantryItem = {
  id: string
  name: string
  amount: string
  category: PantryCategory
  useBy: string | null
  createdAt: string
  updatedAt: string
}

export type PantryItemDraft = {
  name: string
  amount: string
  category: PantryCategory
  useBy: string | null
}

export type EquipmentOption = {
  name: string
  enabled: boolean
}

export type ExpiryNotification = {
  itemId: string
  itemName: string
  useBy: string
  daysUntilUseBy: number
  message: string
}

export type RecipeSuggestion = {
  id: string
  name: string
  description: string
  matchedIngredients: string[]
  missingIngredients: string[]
  requiredEquipment: string[]
  minutes: number
  estimatedCaloriesPerServing: number
}
