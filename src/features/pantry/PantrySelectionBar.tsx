import type { BulkRequest, PantryItem } from '../../types'
import './bulk.css'

type PantrySelectionBarProps = {
  selectedItems: PantryItem[]
  onClear: () => void
  onBulkEdit: (action: BulkRequest['action'], items: PantryItem[]) => void
}

export function PantrySelectionBar({ selectedItems, onClear, onBulkEdit }: PantrySelectionBarProps) {
  const count = selectedItems.length

  return (
    <div className="selection-bar" role="group" aria-label="Selected items">
      {/* Always present, because screen readers only announce changes to an existing status. */}
      <span role="status">
        {count === 0 ? 'Select items to change or remove several at once' : `${count} selected`}
      </span>
      {count > 0 && (
        <span className="selection-actions">
          <button className="secondary-button" type="button" onClick={() => onBulkEdit('update', selectedItems)}>
            Change selected
          </button>
          <button className="secondary-button" type="button" onClick={() => onBulkEdit('remove', selectedItems)}>
            Remove selected
          </button>
          <button className="secondary-button" type="button" onClick={onClear}>
            Clear selection
          </button>
        </span>
      )}
    </div>
  )
}
