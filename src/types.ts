export type PantryItem = {
  id: string
  name: string
  amount: string
  category: string
  useBy: string | null
  createdAt: string
  updatedAt: string
}

export type PantryItemDraft = {
  name: string
  amount: string
  category: string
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

export type SavedRecipe = {
  recipeId: string
  savedAt: string
  available: boolean
  name: string | null
  description: string | null
  minutes: number | null
  estimatedCaloriesPerServing: number | null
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
