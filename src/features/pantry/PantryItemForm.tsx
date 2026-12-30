import { useState, type FormEvent } from 'react'
import { categoryCatalog, type PantryCategory } from '../../lib/categories'
import type { PantryItem, PantryItemDraft } from '../../types'

type PantryItemFormProps = {
  item: PantryItem | null
  isSaving: boolean
  error: string
  onClose: () => void
  onSubmit: (input: PantryItemDraft) => void
}

export function PantryItemForm({
  item,
  isSaving,
  error,
  onClose,
  onSubmit,
}: PantryItemFormProps) {
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(item?.amount ?? '')
  const [category, setCategory] = useState<PantryCategory>(item?.category ?? categoryCatalog[0].name)
  const [useBy, setUseBy] = useState(item?.useBy ?? '')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit({ name: name.trim(), amount: amount.trim(), category, useBy: useBy || null })
  }

  return (
    <div className="modal-backdrop">
      <section className="item-dialog" role="dialog" aria-modal="true" aria-labelledby="item-dialog-title">
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{item ? 'Pantry' : 'New pantry item'}</p>
            <h2 id="item-dialog-title">{item ? 'Edit item' : 'Add an item'}</h2>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="Close form">×</button>
        </div>

        <form className="item-form" onSubmit={submit}>
          <label>
            Item name
            <input
              autoFocus
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Baby spinach"
            />
          </label>
          <div className="form-row">
            <label>
              Amount
              <input
                required
                maxLength={80}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="1 bag"
              />
            </label>
            <label>
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as PantryCategory)}
              >
                {categoryCatalog.map((option) => (
                  <option key={option.name} value={option.name}>{option.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Use-by date <span className="optional-label">Optional</span>
            <input type="date" value={useBy} onChange={(event) => setUseBy(event.target.value)} />
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="dialog-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={isSaving}>Cancel</button>
            <button className="primary-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : item ? 'Save changes' : 'Add to pantry'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
