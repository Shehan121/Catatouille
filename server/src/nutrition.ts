import type { RecipeIngredient, RecipeTemplate } from './catalog.js'

function ingredientGrams({ label, quantity, unit, gramsPerUnit }: RecipeIngredient): number {
  if (unit === 'g') return quantity
  const grams = gramsPerUnit?.[unit]
  if (grams === undefined) throw new Error(`No weight is known for one ${unit} of ${label}`)
  return quantity * grams
}

/** Rounded to 10 kcal, because typical food values do not support more precision. */
export function estimateCaloriesPerServing(recipe: Pick<RecipeTemplate, 'ingredients' | 'servings'>): number {
  const total = recipe.ingredients.reduce(
    (sum, ingredient) => sum + (ingredientGrams(ingredient) * ingredient.caloriesPer100g) / 100,
    0,
  )
  return Math.round(total / recipe.servings / 10) * 10
}

/** Scales amounts linearly. Calories per serving stay the same. */
export function scaleIngredients(
  recipe: Pick<RecipeTemplate, 'ingredients' | 'servings'>,
  servings: number,
): RecipeIngredient[] {
  return recipe.ingredients.map((ingredient) => ({
    ...ingredient,
    quantity: (ingredient.quantity * servings) / recipe.servings,
  }))
}

const quarterSigns = ['', '¼', '½', '¾']

/** Keep in step with formatQuantity in src/features/recipes/quantities.ts. */
export function formatQuantity({ quantity, unit }: Pick<RecipeIngredient, 'quantity' | 'unit'>): string {
  if (unit === 'g' || unit === 'ml') return `${Math.max(1, Math.round(quantity))} ${unit}`

  const quarters = Math.max(1, Math.round(quantity * 4))
  const amount = `${Math.floor(quarters / 4) || ''}${quarterSigns[quarters % 4]}`
  if (unit === 'piece') return amount
  if (unit === 'slice' || unit === 'clove') return `${amount} ${unit}${quarters <= 4 ? '' : 's'}`
  return `${amount} ${unit}`
}
