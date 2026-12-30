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

export function formatQuantity({ quantity, unit }: Pick<RecipeIngredient, 'quantity' | 'unit'>): string {
  if (unit === 'piece') return String(quantity)
  if (unit === 'slice' || unit === 'clove') return `${quantity} ${unit}${quantity === 1 ? '' : 's'}`
  return `${quantity} ${unit}`
}
