import {
  findRecipeTemplate,
  recipeCatalog,
  type EquipmentName,
  type RecipeIngredient,
  type RecipeStep,
  type RecipeTemplate,
} from './catalog.js'
import { estimateCaloriesPerServing, formatQuantity, scaleIngredients } from './nutrition.js'
import type { IngredientUnit } from './ingredients.js'
import type { PantryItem } from './store.js'

export const defaultReminderLeadDays = 3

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
  /** Every ingredient in recipe order, with the pantry item that covers it, if any. */
  ingredients: Array<{ label: string; amount: string; pantryItem: string | null }>
  optionalIngredients: string[]
  servings: number
  requiredEquipment: EquipmentName[]
  minutes: number
  estimatedCaloriesPerServing: number
}

/** Everything needed to cook a recipe, whether or not the pantry suggests it. */
export type RecipeDetail = {
  id: string
  name: string
  description: string
  servings: number
  minutes: number
  requiredEquipment: EquipmentName[]
  /** Quantities are for `servings`, unformatted so they can be scaled. */
  ingredients: Array<{ label: string; quantity: number; unit: IngredientUnit; pantryItem: string | null }>
  optionalIngredients: string[]
  steps: RecipeStep[]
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

const irregularSingulars: Record<string, string> = {
  calves: 'calf',
  halves: 'half',
  knives: 'knife',
  leaves: 'leaf',
  loaves: 'loaf',
}

// Condiments and processed derivatives that should not satisfy fresh base ingredients
// unless explicitly named in the ingredient's own alias list.
const derivativeTokens = new Set([
  'ketchup',
  'catsup',
  'sauce',
  'paste',
  'puree',
  'soup',
  'juice',
  'salsa',
  'chutney',
  'dip',
  'oil',
  'vinegar',
  'powder',
  'extract',
  'syrup',
  'dressing',
  'seasoning',
  'flavoring',
  'flavouring',
  'chip',
  'crisp',
  'cracker',
  'crumb',
  'jam',
  'jelly',
])

function normalizeToken(token: string): string {
  const irregular = irregularSingulars[token]
  if (irregular) return irregular
  if (token.endsWith('ies') && token.length > 4) {
    return `${token.slice(0, -3)}y`
  }
  if (/(?:ch|sh|x|z|ss|o)es$/.test(token) && token.length > 4) {
    return token.slice(0, -2)
  }
  if (
    token.endsWith('s')
    && !token.endsWith('ss')
    && !token.endsWith('us')
    && !token.endsWith('is')
    && token.length > 3
  ) {
    return token.slice(0, -1)
  }
  return token
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part.length > 0)
    .map(normalizeToken)
}

function containsTokenSequence(tokens: string[], sequence: string[]): boolean {
  if (sequence.length === 0 || sequence.length > tokens.length) return false
  for (let start = 0; start <= tokens.length - sequence.length; start += 1) {
    let allEqual = true
    for (let offset = 0; offset < sequence.length; offset += 1) {
      if (tokens[start + offset] !== sequence[offset]) {
        allEqual = false
        break
      }
    }
    if (allEqual) return true
  }
  return false
}

function matchesIngredient(itemName: string, ingredient: RecipeIngredient): boolean {
  const itemTokens = tokenize(itemName)
  if (itemTokens.length === 0) return false

  const extraExcluded = new Set((ingredient.excludedTokens ?? []).map((token) => normalizeToken(token.toLowerCase())))

  return ingredient.aliases.some((alias) => {
    const aliasTokens = tokenize(alias)
    if (!containsTokenSequence(itemTokens, aliasTokens)) return false

    const allowedTokens = new Set(aliasTokens)
    return itemTokens.every(
      (token) =>
        allowedTokens.has(token)
        || (!derivativeTokens.has(token) && !extraExcluded.has(token)),
    )
  })
}

/** Soonest use-by date first, then undated items, with items past their date as a last resort. */
function sortItemsByUrgency(items: PantryItem[], today: string): PantryItem[] {
  const isExpired = (item: PantryItem) => item.useBy !== null && item.useBy < today
  return [...items].sort((left, right) => {
    if (isExpired(left) !== isExpired(right)) return isExpired(left) ? 1 : -1
    if (!left.useBy && !right.useBy) return left.name.localeCompare(right.name)
    if (!left.useBy) return 1
    if (!right.useBy) return -1
    return left.useBy.localeCompare(right.useBy) || left.name.localeCompare(right.name)
  })
}

/**
 * Matches each recipe ingredient to at most one distinct pantry item (one-to-one)
 * using augmenting paths so shared aliases cannot double-count a single pantry entry.
 */
function matchRecipeIngredients(
  ingredients: RecipeIngredient[],
  orderedItems: PantryItem[],
): Array<PantryItem | undefined> {
  const candidatesByIngredient = ingredients.map((ingredient) => {
    const candidates: number[] = []
    for (let itemIndex = 0; itemIndex < orderedItems.length; itemIndex += 1) {
      if (matchesIngredient(orderedItems[itemIndex].name, ingredient)) {
        candidates.push(itemIndex)
      }
    }
    return candidates
  })

  const ingredientForItem = new Map<number, number>()

  function tryAssign(ingredientIndex: number, visitedItems: Set<number>): boolean {
    for (const itemIndex of candidatesByIngredient[ingredientIndex]) {
      if (visitedItems.has(itemIndex)) continue
      visitedItems.add(itemIndex)

      const existingIngredient = ingredientForItem.get(itemIndex)
      if (existingIngredient === undefined || tryAssign(existingIngredient, visitedItems)) {
        ingredientForItem.set(itemIndex, ingredientIndex)
        return true
      }
    }
    return false
  }

  for (let ingredientIndex = 0; ingredientIndex < ingredients.length; ingredientIndex += 1) {
    tryAssign(ingredientIndex, new Set())
  }

  const matchedItemByIngredient = new Array<PantryItem | undefined>(ingredients.length)
  for (const [itemIndex, ingredientIndex] of ingredientForItem) {
    matchedItemByIngredient[ingredientIndex] = orderedItems[itemIndex]
  }
  return matchedItemByIngredient
}

/** Shopping list needs for the recipe ingredients that no pantry item covers. */
export function getMissingIngredients(
  recipe: RecipeTemplate,
  items: PantryItem[],
  servings = recipe.servings,
): RecipeIngredient[] {
  const today = getCalendarToday()
  const matches = matchRecipeIngredients(recipe.ingredients, sortItemsByUrgency(items, today))
  return scaleIngredients(recipe, servings).filter((_, index) => matches[index] === undefined)
}

export function getRecipeDetail(
  recipe: RecipeTemplate,
  items: PantryItem[],
  today = getCalendarToday(),
): RecipeDetail {
  const matches = matchRecipeIngredients(recipe.ingredients, sortItemsByUrgency(items, today))
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    servings: recipe.servings,
    minutes: recipe.minutes,
    requiredEquipment: recipe.requiredEquipment,
    ingredients: recipe.ingredients.map(({ label, quantity, unit }, index) => ({
      label,
      quantity,
      unit,
      pantryItem: matches[index]?.name ?? null,
    })),
    optionalIngredients: recipe.optionalIngredients ?? [],
    steps: recipe.steps,
    estimatedCaloriesPerServing: estimateCaloriesPerServing(recipe),
  }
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
    const template = findRecipeTemplate(favorite.recipeId)

    return {
      recipeId: favorite.recipeId,
      savedAt: favorite.savedAt,
      available: template !== undefined,
      name: template?.name ?? null,
      description: template?.description ?? null,
      minutes: template?.minutes ?? null,
      estimatedCaloriesPerServing: template ? estimateCaloriesPerServing(template) : null,
    }
  })
}

export function getExpiryNotifications(
  items: PantryItem[],
  today = getCalendarToday(),
  leadDays = defaultReminderLeadDays,
): ExpiryNotification[] {
  return items
    .filter((item): item is PantryItem & { useBy: string } => item.useBy !== null)
    .map((item) => ({
      item,
      daysUntilUseBy: daysBetween(item.useBy, today),
    }))
    .filter(({ daysUntilUseBy }) => daysUntilUseBy <= leadDays)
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

const coverageWeight = 0.7
const urgencyWeight = 0.3
const urgencyWindowDays = 7

/** 1 for an item due today, falling to 0 a week out. Food past its date never earns a boost. */
function getUrgency(item: PantryItem, today: string): number {
  if (!item.useBy) return 0
  const days = daysBetween(item.useBy, today)
  return days < 0 ? 0 : Math.max(0, 1 - days / urgencyWindowDays)
}

export function getRecipeSuggestions(
  items: PantryItem[],
  selectedEquipment: EquipmentName[],
  today = getCalendarToday(),
  catalog: RecipeTemplate[] = recipeCatalog,
): RecipeSuggestion[] {
  const equipment = new Set(selectedEquipment)
  const orderedItems = sortItemsByUrgency(items, today)

  return catalog
    .filter((recipe) => recipe.requiredEquipment.every((tool) => equipment.has(tool)))
    .map((recipe) => {
      const matchedIngredients: string[] = []
      const missingIngredients: string[] = []
      const ingredients: RecipeSuggestion['ingredients'] = []
      let urgency = 0

      const matches = matchRecipeIngredients(recipe.ingredients, orderedItems)
      recipe.ingredients.forEach((ingredient, index) => {
        const match = matches[index]
        ingredients.push({
          label: ingredient.label,
          amount: formatQuantity(ingredient),
          pantryItem: match?.name ?? null,
        })
        if (!match) {
          missingIngredients.push(ingredient.label)
          return
        }

        matchedIngredients.push(match.name)
        urgency = Math.max(urgency, getUrgency(match, today))
      })

      return {
        recipe: {
          id: recipe.id,
          name: recipe.name,
          description: recipe.description,
          matchedIngredients,
          missingIngredients,
          ingredients,
          optionalIngredients: recipe.optionalIngredients ?? [],
          servings: recipe.servings,
          requiredEquipment: recipe.requiredEquipment,
          minutes: recipe.minutes,
          estimatedCaloriesPerServing: estimateCaloriesPerServing(recipe),
        },
        score: coverageWeight * (matchedIngredients.length / recipe.ingredients.length)
          + urgencyWeight * urgency,
      }
    })
    .filter(({ recipe }) => recipe.matchedIngredients.length > 0)
    .sort((first, second) =>
      second.score - first.score
      || first.recipe.name.localeCompare(second.recipe.name),
    )
    .map(({ recipe }) => recipe)
}
