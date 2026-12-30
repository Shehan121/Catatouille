import { useLayoutEffect, useRef } from 'react'
import type { PantryItem, PantryOutcome } from '../../types'

export type RemovalChoice = PantryOutcome | 'unrecorded'

type RemoveItemDialogProps = {
  item: PantryItem
  isSaving: boolean
  error: string
  onClose: () => void
  onChoose: (choice: RemovalChoice) => void
}

export function RemoveItemDialog({
  item,
  isSaving,
  error,
  onClose,
  onChoose,
}: RemoveItemDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  // showModal keeps focus inside the dialog, and close returns it to the opener.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      className="item-dialog remove-dialog"
      ref={dialogRef}
      aria-labelledby="remove-dialog-title"
      aria-describedby="remove-dialog-copy"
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
          <h2 id="remove-dialog-title">Remove {item.name}</h2>
        </div>
      </div>
      <p className="remove-copy" id="remove-dialog-copy">
        What happened to it? Used and thrown away items are kept in your food history.
      </p>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="remove-choices">
        <button className="primary-button" type="button" onClick={() => onChoose('consumed')} disabled={isSaving}>
          Used it
        </button>
        <button className="secondary-button" type="button" onClick={() => onChoose('discarded')} disabled={isSaving}>
          Threw it away
        </button>
        <button className="secondary-button" type="button" onClick={() => onChoose('unrecorded')} disabled={isSaving}>
          Remove without recording
        </button>
        <button className="secondary-button" type="button" onClick={onClose} disabled={isSaving}>
          Cancel
        </button>
      </div>
    </dialog>
  )
}
