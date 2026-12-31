import { useEffect, useRef, useState, type FormEvent } from 'react'
import { categoryCatalog, type PantryCategory } from '../../lib/categories'
import type { PantryItem, PantryItemDraft } from '../../types'
import { LabelScanner } from '../scan/LabelScanner'
import type { ScanResult } from '../scan/parseLabel'

type PantryItemFormProps = {
  item: PantryItem | null
  isSaving: boolean
  error: string
  onClose: () => void
  onSubmit: (input: PantryItemDraft) => void
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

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
  const [lastScan, setLastScan] = useState({ name: '', useBy: '' })
  const dialogRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)

  // Keep the latest close handler without re-registering the dialog listeners on every render.
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const dialog = dialogRef.current

    dialog?.querySelector<HTMLElement>('[data-initial-focus]')?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab' || !dialog) return

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      // Restore focus to the control that opened the dialog, not to the top of the page.
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
    // The dialog manages its own lifetime; re-running this would steal focus on every save attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Fills in what was found, but never replaces something that was typed. */
  function applyScan(result: ScanResult) {
    const scanned = { name: result.name?.value ?? '', useBy: result.dates[0]?.value ?? '' }
    setName((current) => (current.trim() === '' || current === lastScan.name ? scanned.name : current))
    setUseBy((current) => (current === '' || current === lastScan.useBy ? scanned.useBy : current))
    setLastScan(scanned)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit({ name: name.trim(), amount: amount.trim(), category, useBy: useBy || null })
  }

  return (
    <div className="modal-backdrop">
      <section
        className="item-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-dialog-title"
        aria-describedby="item-form-hint"
        ref={dialogRef}
      >
        <p className="visually-hidden" id="item-form-hint">
          Press Escape to close this form and return to your pantry.
        </p>

        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{item ? 'Pantry' : 'New pantry item'}</p>
            <h2 id="item-dialog-title">{item ? 'Edit item' : 'Add an item'}</h2>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="Close form">×</button>
        </div>

        {!item && (
          <LabelScanner
            name={name}
            useBy={useBy}
            onScanned={applyScan}
            onUseName={setName}
            onUseDate={setUseBy}
          />
        )}

        <form className="item-form" onSubmit={submit}>
          <label>
            Item name
            <input
              data-initial-focus
              required
              maxLength={120}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'item-form-error' : undefined}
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
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'item-form-error' : undefined}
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

          {error && <p className="form-error" id="item-form-error" role="alert">{error}</p>}

          <p className="visually-hidden" role="status">
            {isSaving ? 'Saving pantry item' : ''}
          </p>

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
