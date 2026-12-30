import type { RecipeSuggestion } from '../../types'

export function RecipeIngredients({ recipe }: { recipe: RecipeSuggestion }) {
  const inPantry = recipe.ingredients.filter((ingredient) => ingredient.pantryItem !== null)
  const missing = recipe.ingredients.filter((ingredient) => ingredient.pantryItem === null)

  return (
    <>
      <span className="recipe-ingredients">
        In pantry: {inPantry.map(({ pantryItem, amount }) => `${pantryItem} (needs ${amount})`).join(' · ')}
      </span>
      {missing.length > 0 && (
        <span className="recipe-missing">
          Also needs: {missing.map(({ label, amount }) => `${label} (${amount})`).join(' · ')}
        </span>
      )}
      {recipe.optionalIngredients.length > 0 && (
        <span className="recipe-tools">Optional: {recipe.optionalIngredients.join(' · ')}</span>
      )}
    </>
  )
}
