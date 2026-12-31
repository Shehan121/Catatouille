import type { RecipeDetail } from '../../types'

/** Keep in step with maxServings in server/src/schemas.ts. */
export const maxServings = 24

type Quantity = Pick<RecipeDetail['ingredients'][number], 'quantity' | 'unit'>

const quarterSigns = ['', '¼', '½', '¾']

/** Keep in step with formatQuantity in server/src/nutrition.ts, which writes the shopping list. */
export function formatQuantity({ quantity, unit }: Quantity): string {
  if (unit === 'g' || unit === 'ml') return `${Math.max(1, Math.round(quantity))} ${unit}`

  const quarters = Math.max(1, Math.round(quantity * 4))
  const amount = `${Math.floor(quarters / 4) || ''}${quarterSigns[quarters % 4]}`
  if (unit === 'piece') return amount
  if (unit === 'slice' || unit === 'clove') return `${amount} ${unit}${quarters <= 4 ? '' : 's'}`
  return `${amount} ${unit}`
}

export function describeAmount({ quantity, unit }: Quantity, recipeServings: number, servings: number): string {
  return formatQuantity({ quantity: (quantity * servings) / recipeServings, unit })
}
