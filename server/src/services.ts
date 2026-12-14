import { recipeCatalog, type EquipmentName } from './catalog.js'
import type { PantryItem } from './store.js'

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
  requiredEquipment: EquipmentName[]
  minutes: number
  estimatedCaloriesPerServing: number
}

export function resolveServerTimeZone(
  configuredTimeZone: string | undefined = process.env.CATATOUILLE_TIMEZONE,
): string | undefined {
  const trimmed = configuredTimeZone?.trim()
  return trimmed ? trimmed : undefined
}

/**
 * Returns today's YYYY-MM-DD calendar date in a single timezone
 * (server-local by default, or CATATOUILLE_TIMEZONE when set).
 */
export function getCalendarToday(
  now: Date = new Date(),
  timeZone: string | undefined = resolveServerTimeZone(),
): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  if (!year || !month || !day) {
    throw new Error('Unable to determine local calendar date')
  }
  return `${year}-${month}-${day}`
}

function daysBetween(date: string, today: string): number {
  const dateMilliseconds = Date.parse(`${date}T00:00:00.000Z`)
  const todayMilliseconds = Date.parse(`${today}T00:00:00.000Z`)
  return Math.round((dateMilliseconds - todayMilliseconds) / 86_400_000)
}

export function getExpiryNotifications(
  items: PantryItem[],
  today = getCalendarToday(),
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
  today = getCalendarToday(),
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
