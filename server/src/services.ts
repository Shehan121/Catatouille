import { recipeCatalog, type EquipmentName } from './catalog.js'
import type { PantryItem } from './store.js'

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
  requiredEquipment: EquipmentName[]
  minutes: number
  estimatedCaloriesPerServing: number
}

function daysBetween(date: string, today: string): number {
  const dateMilliseconds = Date.parse(`${date}T00:00:00.000Z`)
  const todayMilliseconds = Date.parse(`${today}T00:00:00.000Z`)
  return Math.round((dateMilliseconds - todayMilliseconds) / 86_400_000)
}

export function getSavedRecipes(
  favorites: Array<{ recipeId: string; savedAt: string }>,
): SavedRecipe[] {
  return favorites.map((favorite) => {
    const template = recipeCatalog.find((recipe) => recipe.id === favorite.recipeId)

    return {
      recipeId: favorite.recipeId,
      savedAt: favorite.savedAt,
      available: template !== undefined,
      name: template?.name ?? null,
      description: template?.description ?? null,
      minutes: template?.minutes ?? null,
      estimatedCaloriesPerServing: template?.estimatedCaloriesPerServing ?? null,
    }
  })
}

export function getExpiryNotifications(
  items: PantryItem[],
  today = new Date().toISOString().slice(0, 10),
): ExpiryNotification[] {
  return items
    .filter((item): item is PantryItem & { useBy: string } => item.useBy !== null)
    .map((item) => ({
      item,
      daysUntilUseBy: daysBetween(item.useBy, today),
    }))
    .filter(({ daysUntilUseBy }) => daysUntilUseBy <= 3)
    .sort((first, second) => first.daysUntilUseBy - second.daysUntilUseBy)
    .map(({ item, daysUntilUseBy }) => ({
      itemId: item.id,
      itemName: item.name,
      useBy: item.useBy,
      daysUntilUseBy,
      message: daysUntilUseBy < 0
        ? 'Past its use-by date'
        : daysUntilUseBy === 0
          ? 'Use today'
          : daysUntilUseBy === 1
            ? 'Use tomorrow'
            : `Use in ${daysUntilUseBy} days`,
    }))
}

export function getRecipeSuggestions(
  items: PantryItem[],
  selectedEquipment: EquipmentName[],
  today = new Date().toISOString().slice(0, 10),
): RecipeSuggestion[] {
  const equipment = new Set(selectedEquipment)

  return recipeCatalog
    .filter((recipe) => recipe.requiredEquipment.every((tool) => equipment.has(tool)))
    .map((recipe) => {
      const matchedIngredients: string[] = []
      const missingIngredients: string[] = []
      let soonestUseBy = Number.POSITIVE_INFINITY

      for (const ingredient of recipe.ingredients) {
        const match = items.find((item) => {
          const itemName = item.name.toLowerCase()
          return ingredient.matchers.some((matcher) => itemName.includes(matcher))
        })

        if (!match) {
          missingIngredients.push(ingredient.label)
          continue
        }

        matchedIngredients.push(match.name)
        if (match.useBy) {
          soonestUseBy = Math.min(soonestUseBy, daysBetween(match.useBy, today))
        }
      }

      return {
        recipe: {
          id: recipe.id,
          name: recipe.name,
          description: recipe.description,
          matchedIngredients,
          missingIngredients,
          requiredEquipment: recipe.requiredEquipment,
          minutes: recipe.minutes,
          estimatedCaloriesPerServing: recipe.estimatedCaloriesPerServing,
        },
        soonestUseBy,
      }
    })
    .filter(({ recipe }) => recipe.matchedIngredients.length > 0)
    .sort((first, second) =>
      second.recipe.matchedIngredients.length - first.recipe.matchedIngredients.length
      || first.soonestUseBy - second.soonestUseBy
      || first.recipe.name.localeCompare(second.recipe.name),
    )
    .map(({ recipe }) => recipe)
}
