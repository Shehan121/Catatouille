import type { RecipeSuggestion } from '../../types'

export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'copy-by-hand'

/**
 * Ingredients by the recipe's own names. The names people type for pantry items
 * can be private, so anything that leaves the app must use this instead.
 */
export function groupIngredients(recipe: RecipeSuggestion) {
  const describe = ({ label, amount }: { label: string; amount: string }) => `${label} (${amount})`
  return {
    matched: recipe.ingredients.filter(({ pantryItem }) => pantryItem !== null).map(describe),
    missing: recipe.ingredients.filter(({ pantryItem }) => pantryItem === null).map(describe),
    optional: recipe.optionalIngredients,
  }
}

export function describeRecipe(recipe: RecipeSuggestion): string {
  const { matched, missing, optional } = groupIngredients(recipe)
  const list = (title: string, entries: string[]) =>
    entries.length > 0 ? ['', `${title}:`, ...entries.map((entry) => `- ${entry}`)] : []

  return [
    recipe.name,
    recipe.description,
    '',
    `Serves ${recipe.servings}, ${recipe.minutes} min, about ${recipe.estimatedCaloriesPerServing} kcal per serving`,
    ...(recipe.requiredEquipment.length > 0 ? [`Equipment: ${recipe.requiredEquipment.join(', ')}`] : []),
    ...list('Already have', matched),
    ...list('Still need', missing),
    ...list('Optional', optional),
  ].join('\n')
}

/** Shares text only. A link would point at a private server that others cannot open. */
export async function shareRecipe(recipe: RecipeSuggestion): Promise<ShareOutcome> {
  const text = describeRecipe(recipe)

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: recipe.name, text })
      return 'shared'
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      console.warn('Sharing failed, copying the recipe instead', error)
    }
  }

  try {
    // Missing on plain http, which is common on a home network.
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch (error: unknown) {
    console.warn('Copying failed, showing the recipe text instead', error)
    return 'copy-by-hand'
  }
}
