import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { categoryCatalog, type PantryCategory } from '../../lib/categories'
import type { BulkChanges, BulkRequest, PantryItem, PantryOutcome } from '../../types'
import './bulk.css'

export type BulkReport = {
  message: string
  failures: Array<{ id: string; name: string; reason: string }>
}

type BulkDialogProps = {
  items: PantryItem[]
  isSaving: boolean
  error: string
  /** Set when only some of the items could be changed. */
  report: BulkReport | null
  onClose: () => void
  onSubmit: (change: BulkRequest) => void
}

type BulkShellProps = Omit<BulkDialogProps, 'onSubmit'> & {
  title: string
  copy: string
  initialFocus: RefObject<HTMLElement | null>
  children: ReactNode
}

function countItems(items: PantryItem[]): string {
  return `${items.length} ${items.length === 1 ? 'item' : 'items'}`
}

function BulkShell({
  title,
  copy,
  items,
  isSaving,
  error,
  report,
  initialFocus,
  onClose,
  children,
}: BulkShellProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    initialFocus.current?.focus()
    return () => {
      dialog?.close()
      // The button that opened this is gone once nothing is selected any more.
      window.setTimeout(() => {
        if (document.activeElement === document.body) document.getElementById('pantry-heading')?.focus()
      })
    }
  }, [initialFocus])

  return (
    <dialog
      className="item-dialog remove-dialog"
      ref={dialogRef}
      aria-labelledby="bulk-dialog-title"
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        if (!isSaving) onClose()
      }}
    >
      <div className="dialog-heading">
        <div>
          <p className="eyebrow">Pantry</p>
          <h2 id="bulk-dialog-title">{title}</h2>
        </div>
      </div>

      {report ? (
        <>
          <div role="alert">
            <p className="remove-copy">
              {report.message}. {report.failures.length} could not be changed:
            </p>
            <ul className="bulk-names">
              {report.failures.map((failure) => (
                <li key={failure.id}><strong>{failure.name}</strong>: {failure.reason}</li>
              ))}
            </ul>
          </div>
          <div className="dialog-actions">
            <button autoFocus className="primary-button" type="button" onClick={onClose}>Close</button>
          </div>
        </>
      ) : (
        <>
          <p className="remove-copy">{copy}</p>
          <ul className="bulk-names" aria-label="Items">
            {items.map((item) => (
              <li key={item.id}><strong>{item.name}</strong> {item.amount}</li>
            ))}
          </ul>
          {error && <p className="form-error" role="alert">{error}</p>}
          {children}
        </>
      )}
    </dialog>
  )
}

export function BulkRemoveDialog({ onSubmit, ...shell }: BulkDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const { items, isSaving, onClose } = shell

  function remove(outcome: PantryOutcome | null) {
    onSubmit({ action: 'remove', ids: items.map((item) => item.id), outcome })
  }

  return (
    <BulkShell
      {...shell}
      title={`Remove ${countItems(items)}`}
      copy="What happened to them? This applies to every item below and cannot be undone."
      // Cancel has focus first, so a stray Enter removes nothing.
      initialFocus={cancelRef}
    >
      <div className="remove-choices">
        <button className="primary-button" type="button" onClick={() => remove('consumed')} disabled={isSaving}>
          Used them all
        </button>
        <button className="secondary-button" type="button" onClick={() => remove('discarded')} disabled={isSaving}>
          Threw them all away
        </button>
        <button className="secondary-button" type="button" onClick={() => remove(null)} disabled={isSaving}>
          Remove without recording
        </button>
        <button className="secondary-button" type="button" ref={cancelRef} onClick={onClose} disabled={isSaving}>
          Cancel
        </button>
      </div>
    </BulkShell>
  )
}

export function BulkUpdateDialog({ onSubmit, ...shell }: BulkDialogProps) {
  const categoryRef = useRef<HTMLSelectElement>(null)
  const [category, setCategory] = useState<PantryCategory | ''>('')
  const [dateChange, setDateChange] = useState<'keep' | 'set' | 'clear'>('keep')
  const [useBy, setUseBy] = useState('')
  const { items, isSaving, onClose } = shell

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const changes: BulkChanges = {}
    if (category) changes.category = category
    if (dateChange !== 'keep') changes.useBy = dateChange === 'set' ? useBy : null
    onSubmit({ action: 'update', ids: items.map((item) => item.id), changes })
  }

  return (
    <BulkShell
      {...shell}
      title={`Change ${countItems(items)}`}
      copy="Your changes apply to every item below. Anything you leave alone stays as it is."
      initialFocus={categoryRef}
    >
      <form className="item-form bulk-form" onSubmit={submit}>
        <label>
          Category
          <select
            ref={categoryRef}
            value={category}
            onChange={(event) => setCategory(event.target.value as PantryCategory | '')}
          >
            <option value="">Leave as it is</option>
            {categoryCatalog.map((option) => (
              <option key={option.name} value={option.name}>{option.name}</option>
            ))}
          </select>
        </label>
        <label>
          Use-by date
          <select value={dateChange} onChange={(event) => setDateChange(event.target.value as typeof dateChange)}>
            <option value="keep">Leave as it is</option>
            <option value="set">Set a new date</option>
            <option value="clear">Remove the date</option>
          </select>
        </label>
        {dateChange === 'set' && (
          <label>
            New use-by date
            <input required type="date" value={useBy} onChange={(event) => setUseBy(event.target.value)} />
          </label>
        )}
        <div className="dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose} disabled={isSaving}>Cancel</button>
          <button
            className="primary-button"
            type="submit"
            disabled={isSaving || (category === '' && dateChange === 'keep')}
          >
            {isSaving ? 'Saving…' : `Change ${countItems(items)}`}
          </button>
        </div>
      </form>
    </BulkShell>
  )
}
