import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { EquipmentOption, PantryItemDraft } from '../../types'
import { starterItems } from './starterItems'
import './setup.css'

type SetupPanelProps = {
  equipment: EquipmentOption[]
  /** false shows only the offer, true shows the steps. */
  isOpen: boolean
  isSaving: boolean
  error: string
  onOpen: () => void
  onDismiss: () => void
  onFinish: (equipment: string[], items: PantryItemDraft[]) => void
}

type StarterChoice = { amount: string; useBy: string }

export function SetupPanel({
  equipment,
  isOpen,
  isSaving,
  error,
  onOpen,
  onDismiss,
  onFinish,
}: SetupPanelProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [step, setStep] = useState<'equipment' | 'items'>('equipment')
  // Only what was changed here, so a change in the equipment panel meanwhile is not undone.
  const [changedTools, setChangedTools] = useState<Record<string, boolean>>({})
  const [chosenItems, setChosenItems] = useState<Record<string, StarterChoice>>({})

  useEffect(() => {
    if (isOpen) headingRef.current?.focus()
  }, [isOpen, step])

  const isToolEnabled = (tool: EquipmentOption) => changedTools[tool.name] ?? tool.enabled
  const chosenCount = Object.keys(chosenItems).length

  function toggleItem(name: string, amount: string) {
    const { [name]: existing, ...others } = chosenItems
    setChosenItems(existing ? others : { ...others, [name]: { amount, useBy: '' } })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 'equipment') {
      setStep('items')
      return
    }
    onFinish(
      equipment.filter(isToolEnabled).map((tool) => tool.name),
      starterItems.flatMap(({ name, category }) => {
        const choice = chosenItems[name]
        return choice ? [{ name, category, amount: choice.amount.trim(), useBy: choice.useBy || null }] : []
      }),
    )
  }

  if (!isOpen) {
    return (
      <section className="setup-panel setup-offer" aria-labelledby="setup-heading">
        <div>
          <h2 id="setup-heading">Set up your kitchen</h2>
          <p>Two short steps: your equipment, then food you already have. You can skip this.</p>
        </div>
        <div className="setup-actions">
          <button className="secondary-button" type="button" onClick={onDismiss}>Not now</button>
          <button className="primary-button" type="button" onClick={onOpen}>Start setup</button>
        </div>
      </section>
    )
  }

  return (
    <section className="setup-panel" aria-labelledby="setup-heading">
      <p className="eyebrow">Kitchen setup, step {step === 'equipment' ? 1 : 2} of 2</p>
      <h2 id="setup-heading" ref={headingRef} tabIndex={-1}>
        {step === 'equipment' ? 'What can you cook with?' : 'What do you already have?'}
      </h2>
      <form onSubmit={submit}>
        {step === 'equipment' ? (
          <>
            <p>Recipe ideas only use equipment you have. You can change this later.</p>
            <div className="setup-tools">
              {equipment.map((tool) => (
                <label key={tool.name}>
                  <input
                    type="checkbox"
                    checked={isToolEnabled(tool)}
                    onChange={() => setChangedTools({ ...changedTools, [tool.name]: !isToolEnabled(tool) })}
                  />
                  {tool.name}
                </label>
              ))}
            </div>
          </>
        ) : (
          <>
            <p>Pick what is in your kitchen. Add the use-by date from the pack to get a reminder.</p>
            <ul className="setup-items">
              {starterItems.map(({ name, amount }) => {
                const choice = chosenItems[name]
                return (
                  <li key={name}>
                    <label>
                      <input type="checkbox" checked={Boolean(choice)} onChange={() => toggleItem(name, amount)} />
                      {name}
                    </label>
                    {choice && (
                      <span className="setup-details">
                        <input
                          required
                          maxLength={80}
                          aria-label={`Amount of ${name}`}
                          value={choice.amount}
                          onChange={(event) => setChosenItems({
                            ...chosenItems,
                            [name]: { ...choice, amount: event.target.value },
                          })}
                        />
                        <input
                          type="date"
                          aria-label={`Use-by date for ${name}, optional`}
                          value={choice.useBy}
                          onChange={(event) => setChosenItems({
                            ...chosenItems,
                            [name]: { ...choice, useBy: event.target.value },
                          })}
                        />
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="setup-actions">
          <button className="secondary-button" type="button" onClick={onDismiss} disabled={isSaving}>
            Close setup
          </button>
          {step === 'items' && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => setStep('equipment')}
              disabled={isSaving}
            >
              Back
            </button>
          )}
          <button className="primary-button" type="submit" disabled={isSaving}>
            {step === 'equipment'
              ? 'Next'
              : isSaving
                ? 'Saving…'
                : chosenCount === 0
                  ? 'Finish without items'
                  : `Finish and add ${chosenCount} ${chosenCount === 1 ? 'item' : 'items'}`}
          </button>
        </div>
      </form>
    </section>
  )
}
