import { Trash2 } from 'lucide-react'
import type { ShoppingItem } from '../../types'
import './shopping.css'

type ShoppingListPanelProps = {
  items: ShoppingItem[]
  isSaving: boolean
  isLoading: boolean
  loadFailed: boolean
  onTogglePurchased: (item: ShoppingItem) => void
  onRemove: (item: ShoppingItem) => void
}

export function ShoppingListPanel({
  items,
  isSaving,
  isLoading,
  loadFailed,
  onTogglePurchased,
  onRemove,
}: ShoppingListPanelProps) {
  const remaining = items.filter((item) => !item.purchased).length

  return (
    <section className="shopping-section" id="shopping" aria-labelledby="shopping-heading">
      <div className="section-heading">
        <div>
          <h2 id="shopping-heading">Shopping list</h2>
          <p>What your chosen recipes need and your pantry does not have</p>
        </div>
        {items.length > 0 && <span className="item-total">{remaining} left to buy</span>}
      </div>
      {items.length === 0 ? (
        <p className="empty-note">
          {isLoading
            ? 'Loading your shopping list'
            : loadFailed
              ? 'Your shopping list could not be loaded'
              : 'Your list is empty. Add missing ingredients from a recipe idea.'}
        </p>
      ) : (
        <ul className="shopping-list">
          {items.map((item) => (
            <li key={item.id} className={item.purchased ? 'is-purchased' : undefined}>
              <label>
                <input
                  type="checkbox"
                  checked={item.purchased}
                  disabled={isSaving}
                  aria-label={`Purchased ${item.name}, ${item.amount}`}
                  onChange={() => onTogglePurchased(item)}
                />
                <span>
                  <strong>{item.name}</strong> <span className="shopping-amount">{item.amount}</span>
                  <small>For {item.recipes.join(' · ')}</small>
                </span>
              </label>
              <span className="item-actions">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onRemove(item)}
                  aria-label={`Remove ${item.name} from shopping list`}
                >
                  <Trash2 size={15} strokeWidth={1.7} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
