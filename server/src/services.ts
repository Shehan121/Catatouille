import {
  recipeCatalog,
  type EquipmentName,
  type RecipeIngredient,
  type RecipeTemplate,
} from './catalog.js'
import type { PantryItem } from './store.js'

export const defaultReminderLeadDays = 3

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

function sortItemsByUrgency(items: PantryItem[]): PantryItem[] {
  return [...items].sort((left, right) => {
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

function daysBetween(date: string, today: string): number {
  const dateMilliseconds = Date.parse(`${date}T00:00:00.000Z`)
  const todayMilliseconds = Date.parse(`${today}T00:00:00.000Z`)
  return Math.round((dateMilliseconds - todayMilliseconds) / 86_400_000)
}

export function getExpiryNotifications(
  items: PantryItem[],
  today = new Date().toISOString().slice(0, 10),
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

export function getRecipeSuggestions(
  items: PantryItem[],
  selectedEquipment: EquipmentName[],
  today = new Date().toISOString().slice(0, 10),
  catalog: RecipeTemplate[] = recipeCatalog,
): RecipeSuggestion[] {
  const equipment = new Set(selectedEquipment)
  const orderedItems = sortItemsByUrgency(items)

  return catalog
    .filter((recipe) => recipe.requiredEquipment.every((tool) => equipment.has(tool)))
    .map((recipe) => {
      const matchedIngredients: string[] = []
      const missingIngredients: string[] = []
      let soonestUseBy = Number.POSITIVE_INFINITY

      const matches = matchRecipeIngredients(recipe.ingredients, orderedItems)
      recipe.ingredients.forEach((ingredient, index) => {
        const match = matches[index]
        if (!match) {
          missingIngredients.push(ingredient.label)
          return
        }

        matchedIngredients.push(match.name)
        if (match.useBy) {
          soonestUseBy = Math.min(soonestUseBy, daysBetween(match.useBy, today))
        }
      })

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
