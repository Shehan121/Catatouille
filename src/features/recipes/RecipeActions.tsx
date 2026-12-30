import { Printer, Share2 } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { RecipeSuggestion } from '../../types'
import { describeRecipe, groupIngredients, shareRecipe } from './shareRecipe'
import './recipes.css'

type RecipeActionsProps = {
  recipe: RecipeSuggestion
  onNotice: (message: string) => void
}

export function RecipeActions({ recipe, onNotice }: RecipeActionsProps) {
  const [isPrinting, setIsPrinting] = useState(false)
  const [isCopyingByHand, setIsCopyingByHand] = useState(false)
  const isSharing = useRef(false)

  function print() {
    window.addEventListener('afterprint', () => setIsPrinting(false), { once: true })
    // The sheet must be on the page before the browser takes its picture of it.
    flushSync(() => setIsPrinting(true))
    window.print()
  }

  async function share() {
    // Browsers refuse a second share while the first one is still open.
    if (isSharing.current) return
    isSharing.current = true
    try {
      const outcome = await shareRecipe(recipe)
      if (outcome === 'copied') onNotice(`${recipe.name} copied. Paste it into a message to share it`)
      if (outcome === 'copy-by-hand') setIsCopyingByHand(true)
    } finally {
      isSharing.current = false
    }
  }

  return (
    <>
      <button className="secondary-button" type="button" onClick={print} aria-label={`Print ${recipe.name}`}>
        <Printer size={14} strokeWidth={1.7} aria-hidden="true" /> Print
      </button>
      <button
        className="secondary-button"
        type="button"
        onClick={() => void share()}
        aria-label={`Share ${recipe.name}`}
      >
        <Share2 size={14} strokeWidth={1.7} aria-hidden="true" /> Share
      </button>
      {isPrinting && createPortal(<RecipePrintSheet recipe={recipe} />, document.body)}
      {isCopyingByHand && <CopyRecipeDialog recipe={recipe} onClose={() => setIsCopyingByHand(false)} />}
    </>
  )
}

function RecipePrintSheet({ recipe }: { recipe: RecipeSuggestion }) {
  const { matched, missing, optional } = groupIngredients(recipe)
  const groups = [
    { title: 'Already have', entries: matched },
    { title: 'Still need', entries: missing },
    { title: 'Optional', entries: optional },
  ].filter(({ entries }) => entries.length > 0)

  return (
    <section className="print-sheet" aria-label={`${recipe.name}, print version`}>
      <h1>{recipe.name}</h1>
      <p>{recipe.description}</p>
      <p>
        Serves {recipe.servings} · {recipe.minutes} min · About {recipe.estimatedCaloriesPerServing} kcal per serving
      </p>
      {recipe.requiredEquipment.length > 0 && <p>Equipment: {recipe.requiredEquipment.join(', ')}</p>}
      {groups.map(({ title, entries }) => (
        <div className="print-group" key={title}>
          <h2>{title}</h2>
          <ul>
            {entries.map((entry) => <li key={entry}>{entry}</li>)}
          </ul>
        </div>
      ))}
    </section>
  )
}

function CopyRecipeDialog({ recipe, onClose }: { recipe: RecipeSuggestion; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    textRef.current?.select()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      className="item-dialog remove-dialog"
      ref={dialogRef}
      aria-labelledby="copy-recipe-title"
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-heading">
        <h2 id="copy-recipe-title">Share {recipe.name}</h2>
      </div>
      <label className="copy-recipe">
        This browser can’t share or copy for you. Copy this text and paste it into a message.
        <textarea ref={textRef} readOnly rows={12} value={describeRecipe(recipe)} />
      </label>
      <div className="dialog-actions">
        <button className="primary-button" type="button" onClick={onClose}>Close</button>
      </div>
    </dialog>
  )
}
