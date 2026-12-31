import { Clock3, Minus, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ApiError, pantryApi } from '../../lib/api'
import { readRecipeCopy, saveRecipeCopy } from '../../lib/offlineCopy'
import type { EquipmentOption, RecipeDetail } from '../../types'
import { readCookingProgress, saveCookingProgress, type CookingProgress } from './cookingProgress'
import { describeAmount, maxServings } from './quantities'
import './recipeDetail.css'

type RecipeDetailDialogProps = {
  recipeId: string
  equipment: EquipmentOption[]
  /** The page's own messages are behind the dialog, so they are repeated here. */
  notice: string
  error: string
  isSavingShopping: boolean
  onAddToList: (recipeId: string, servings: number) => void
  onClose: () => void
}

export function RecipeDetailDialog({ recipeId, onClose, ...props }: RecipeDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isCopy, setIsCopy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)

  // showModal keeps focus inside the dialog, and close returns it to the opener.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    let isCurrent = true
    pantryApi.getRecipe(recipeId)
      .then((loaded) => {
        saveRecipeCopy(loaded)
        if (isCurrent) setRecipe(loaded)
      })
      .catch((error: unknown) => {
        if (!isCurrent) return
        const copy = error instanceof ApiError && error.kind === 'connection' ? readRecipeCopy(recipeId) : null
        if (copy) {
          setRecipe(copy)
          setIsCopy(true)
          return
        }
        setLoadError(error instanceof ApiError && error.status === 404
          ? 'This recipe is no longer in the catalog.'
          : `The recipe could not be loaded. ${error instanceof Error ? error.message : ''}`)
      })
    return () => {
      isCurrent = false
    }
  }, [recipeId, attempt])

  return (
    <dialog
      className="item-dialog remove-dialog recipe-dialog"
      ref={dialogRef}
      aria-labelledby="recipe-dialog-title"
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-heading">
        <div>
          <p className="eyebrow">Recipe</p>
          <h2 id="recipe-dialog-title">{recipe?.name ?? (loadError ? 'Recipe not available' : 'Loading recipe')}</h2>
        </div>
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close recipe">×</button>
      </div>
      {isCopy && (
        <p className="detail-note" role="status">
          No connection. What you have in your pantry is from the last time you opened this recipe.
        </p>
      )}
      {recipe ? (
        <RecipeContent recipe={recipe} {...props} />
      ) : loadError ? (
        <div role="alert">
          <p className="form-error">{loadError}</p>
          <div className="dialog-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setLoadError('')
                setAttempt((count) => count + 1)
              }}
            >
              Try again
            </button>
          </div>
        </div>
      ) : (
        <p className="empty-note" role="status">Loading the recipe</p>
      )}
    </dialog>
  )
}

type RecipeContentProps = Omit<RecipeDetailDialogProps, 'recipeId' | 'onClose'> & { recipe: RecipeDetail }

function RecipeContent({ recipe, equipment, notice, error, isSavingShopping, onAddToList }: RecipeContentProps) {
  const [progress, setProgress] = useState<CookingProgress>(
    () => readCookingProgress(recipe.id) ?? { servings: recipe.servings, done: [], isCooking: false },
  )
  // Before that, the messages are about something done elsewhere on the page.
  const [hasUsedList, setHasUsedList] = useState(false)
  const { servings, isCooking } = progress
  const missing = recipe.ingredients.filter(({ pantryItem }) => pantryItem === null)
  const sectionHeading = useRef<HTMLHeadingElement>(null)

  function update(change: Partial<CookingProgress>) {
    const next = { ...progress, ...change }
    saveCookingProgress(recipe.id, next)
    setProgress(next)
  }

  function switchMode(change: Partial<CookingProgress>) {
    update(change)
    // The button that was pressed is gone now.
    window.setTimeout(() => sectionHeading.current?.focus())
  }

  const ingredientList = (
    <ul className="detail-ingredients">
      {recipe.ingredients.map((ingredient) => (
        <li key={ingredient.label}>
          <span>
            {ingredient.label}
            <small>{ingredient.pantryItem === null ? 'Not in your pantry' : `In pantry: ${ingredient.pantryItem}`}</small>
          </span>
          <strong>{describeAmount(ingredient, recipe.servings, servings)}</strong>
        </li>
      ))}
    </ul>
  )

  if (isCooking) {
    return (
      <CookingMode
        recipe={recipe}
        progress={progress}
        headingRef={sectionHeading}
        onChange={(done) => update({ done })}
        onBack={() => switchMode({ isCooking: false })}
        onFinish={() => switchMode({ isCooking: false, done: [] })}
      >
        {ingredientList}
      </CookingMode>
    )
  }

  return (
    <>
      <p className="remove-copy">{recipe.description}</p>
      <p className="detail-facts">
        <span><Clock3 size={15} strokeWidth={1.6} aria-hidden="true" /> {recipe.minutes} min</span>
        <span>About {recipe.estimatedCaloriesPerServing} kcal / serving</span>
      </p>

      <div className="servings-control" role="group" aria-label="Servings">
        <button
          type="button"
          aria-label="Fewer servings"
          disabled={servings <= 1}
          onClick={() => update({ servings: servings - 1 })}
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <span role="status">{servings} {servings === 1 ? 'serving' : 'servings'}</span>
        <button
          type="button"
          aria-label="More servings"
          disabled={servings >= maxServings}
          onClick={() => update({ servings: servings + 1 })}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>

      <h3 ref={sectionHeading} tabIndex={-1}>Ingredients</h3>
      {ingredientList}
      {recipe.optionalIngredients.length > 0 && (
        <p className="detail-note">Optional, to taste: {recipe.optionalIngredients.join(', ')}</p>
      )}
      {missing.length > 0 && (
        <button
          className="secondary-button"
          type="button"
          disabled={isSavingShopping}
          onClick={() => {
            setHasUsedList(true)
            onAddToList(recipe.id, servings)
          }}
        >
          Add missing to shopping list
        </button>
      )}
      <p className="detail-note" role="status">{hasUsedList && !error ? notice : ''}</p>
      {hasUsedList && error && <p className="form-error" role="alert">{error}</p>}

      <h3>Equipment</h3>
      {recipe.requiredEquipment.length === 0 ? (
        <p className="detail-note">No special equipment needed</p>
      ) : (
        <ul className="detail-equipment">
          {recipe.requiredEquipment.map((name) => (
            <li key={name}>
              {name}
              {!equipment.some((tool) => tool.name === name && tool.enabled) && ' (not switched on in your kitchen)'}
            </li>
          ))}
        </ul>
      )}

      <h3>Steps</h3>
      <ol className="detail-steps">
        {recipe.steps.map((step) => (
          <li key={step.text}>{step.text} <small>{step.minutes} min</small></li>
        ))}
      </ol>
      {servings !== recipe.servings && (
        <p className="detail-note">
          Times are for {recipe.servings} servings. A different amount can take more or less time.
        </p>
      )}
      <div className="dialog-actions">
        <button className="primary-button" type="button" onClick={() => switchMode({ isCooking: true })}>
          {progress.done.length > 0 ? 'Continue cooking' : 'Start cooking'}
        </button>
      </div>
    </>
  )
}

type CookingModeProps = {
  recipe: RecipeDetail
  progress: CookingProgress
  headingRef: RefObject<HTMLHeadingElement | null>
  children: ReactNode
  onChange: (done: number[]) => void
  onBack: () => void
  onFinish: () => void
}

function CookingMode({ recipe, progress, headingRef, children, onChange, onBack, onFinish }: CookingModeProps) {
  const isDone = (index: number) => progress.done.includes(index)
  const current = recipe.steps.findIndex((_, index) => !isDone(index))
  const doneCount = recipe.steps.filter((_, index) => isDone(index)).length

  return (
    <>
      <h3 ref={headingRef} tabIndex={-1}>Cooking for {progress.servings}</h3>
      <p className="detail-note" role="status">
        {current === -1 ? 'All steps done. Enjoy your meal!' : `${doneCount} of ${recipe.steps.length} steps done`}
      </p>
      <details className="cooking-ingredients">
        <summary>Ingredients</summary>
        {children}
      </details>
      <ol className="cooking-steps">
        {recipe.steps.map((step, index) => (
          <li
            key={step.text}
            className={isDone(index) ? 'is-done' : index === current ? 'is-current' : undefined}
            aria-current={index === current ? 'step' : undefined}
          >
            <label>
              <input
                type="checkbox"
                checked={isDone(index)}
                onChange={() => onChange(isDone(index)
                  ? progress.done.filter((done) => done !== index)
                  : [...progress.done, index])}
              />
              <span>
                <small>Step {index + 1} · {step.minutes} min</small>
                {step.text}
              </span>
            </label>
          </li>
        ))}
      </ol>
      <div className="dialog-actions">
        <button className="secondary-button" type="button" onClick={onBack}>Back to recipe</button>
        {current === -1 && (
          <button className="primary-button" type="button" onClick={onFinish}>Finish</button>
        )}
      </div>
    </>
  )
}
