import type { PantryCategory } from './lib/categories'

export type Session = {
  account: { email: string } | null
  isSignUpOpen: boolean
  isFirstAccount: boolean
}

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

export type PantryOutcome = 'consumed' | 'discarded'

export type HistoryEntry = {
  id: string
  name: string
  amount: string
  category: string
  useBy: string | null
  outcome: PantryOutcome
  recordedAt: string
}

export type BulkRequest =
  | { action: 'remove'; ids: string[]; outcome: PantryOutcome | null }
  | { action: 'update'; ids: string[]; changes: BulkChanges }

export type BulkChanges = Partial<Pick<PantryItemDraft, 'category' | 'useBy'>>

export type BulkResult = {
  succeeded: string[]
  failed: Array<{ id: string; reason: 'not-found' | 'conflict' }>
}

export type PantryExport = {
  format: string
  version: number
  exportedAt: string
  items: PantryItemDraft[]
  equipment: string[]
}

export type DuplicateMode = 'report' | 'skip' | 'keep'

export type ImportDuplicate = {
  row: number
  name: string
  reason: 'already-in-pantry' | 'repeated-in-file'
}

export type ImportSummary = {
  importedCount: number
  skippedCount: number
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

export type ReminderSettings = {
  leadDays: number
}

export type ShoppingItem = {
  id: string
  name: string
  amount: string
  purchased: boolean
  recipes: string[]
}

export type AddRecipeSummary = {
  added: number
  combined: number
  alreadyListed: number
}

export type RecipeSuggestion = {
  id: string
  name: string
  description: string
  matchedIngredients: string[]
  missingIngredients: string[]
  ingredients: Array<{ label: string; amount: string; pantryItem: string | null }>
  optionalIngredients: string[]
  servings: number
  requiredEquipment: string[]
  minutes: number
  estimatedCaloriesPerServing: number
}

export type RecipeDetail = {
  id: string
  name: string
  description: string
  servings: number
  minutes: number
  requiredEquipment: string[]
  /** Quantities are for `servings`. */
  ingredients: Array<{ label: string; quantity: number; unit: string; pantryItem: string | null }>
  optionalIngredients: string[]
  steps: Array<{ text: string; minutes: number }>
  estimatedCaloriesPerServing: number
}

/** Everything the page shows, loaded together. */
export type DashboardData = {
  pantryItems: PantryItem[]
  equipment: EquipmentOption[]
  notifications: ExpiryNotification[]
  today: string
  reminderSettings: ReminderSettings
  recipes: RecipeSuggestion[]
  shoppingItems: ShoppingItem[]
  history: HistoryEntry[]
  favorites: SavedRecipe[]
}
