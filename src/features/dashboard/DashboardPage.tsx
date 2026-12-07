import { Bell, Clock3, Heart, Leaf, Milk, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type {
  EquipmentOption,
  ExpiryNotification,
  PantryItem,
  RecipeSuggestion,
  SavedRecipe,
} from '../../types'
import './dashboard.css'

type DashboardPageProps = {
  pantryItems: PantryItem[]
  equipment: EquipmentOption[]
  notifications: ExpiryNotification[]
  recipes: RecipeSuggestion[]
  favorites: SavedRecipe[]
  isLoading: boolean
  isSavingEquipment: boolean
  isSavingFavorite: boolean
  error: string
  onAddItem: () => void
  onEditItem: (item: PantryItem) => void
  onDeleteItem: (item: PantryItem) => void
  onToggleFavorite: (recipeId: string, shouldSave: boolean) => void
  onSaveEquipment: (names: string[]) => void
  onRetry: () => void
}

function formatUseBy(item: PantryItem, reminder?: ExpiryNotification): string {
  if (reminder) return reminder.message
  if (!item.useBy) return 'No date'

  const date = new Date(`${item.useBy}T00:00:00.000Z`)
  return `Use by ${new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)}`
}

export function DashboardPage({
  pantryItems,
  equipment,
  notifications,
  recipes,
  favorites,
  isLoading,
  isSavingEquipment,
  isSavingFavorite,
  error,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onToggleFavorite,
  onSaveEquipment,
  onRetry,
}: DashboardPageProps) {
  const remindersByItem = new Map(notifications.map((reminder) => [reminder.itemId, reminder]))
  const savedRecipeIds = new Set(favorites.map((favorite) => favorite.recipeId))
  const suggestedRecipeIds = new Set(recipes.map((recipe) => recipe.id))
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [expiryState, setExpiryState] = useState('All')
  const [sortBy, setSortBy] = useState('useBy')

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(pantryItems.map((item) => item.category))).sort()],
    [pantryItems],
  )

  const filteredPantryItems = useMemo(() => {
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)

    const filtered = pantryItems.filter((item) => {
      if (search && !item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) {
        return false
      }
      if (category !== 'All' && item.category !== category) return false

      if (expiryState !== 'All') {
        if (!item.useBy) {
          if (expiryState !== 'No date') return false
        } else {
          const useBy = new Date(`${item.useBy}T00:00:00.000Z`)
          const daysUntilUseBy = Math.floor((useBy.getTime() - today.getTime()) / 86_400_000)
          if (expiryState === 'Expired' && daysUntilUseBy >= 0) return false
          if (expiryState === 'Due soon' && (daysUntilUseBy < 0 || daysUntilUseBy > 3)) return false
          if (expiryState === 'Later' && daysUntilUseBy <= 3) return false
        }
      }
      return true
    })

    return [...filtered].sort((left, right) => {
      if (sortBy === 'name') return left.name.localeCompare(right.name)
      if (!left.useBy) return right.useBy ? 1 : left.name.localeCompare(right.name)
      if (!right.useBy) return -1
      return left.useBy.localeCompare(right.useBy) || left.name.localeCompare(right.name)
    })
  }, [category, expiryState, pantryItems, search, sortBy])

  const hasActiveFilters =
    search.trim() !== '' || category !== 'All' || expiryState !== 'All' || sortBy !== 'useBy'

  function clearFilters() {
    setSearch('')
    setCategory('All')
    setExpiryState('All')
    setSortBy('useBy')
  }

  function toggleEquipment(toolName: string) {
    const selected = equipment.filter((tool) => tool.enabled).map((tool) => tool.name)
    const next = selected.includes(toolName)
      ? selected.filter((name) => name !== toolName)
      : [...selected, toolName]
    onSaveEquipment(next)
  }

  return (
    <main className="dashboard" id="overview">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">Your kitchen</p>
          <h1>Use what expires first</h1>
          <p className="welcome-copy">Track groceries, expiry dates and meals that fit your kitchen</p>
        </div>
        <button className="primary-button" type="button" onClick={onAddItem}>
          <Plus size={17} strokeWidth={1.7} aria-hidden="true" />
          Add an item
        </button>
      </section>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onRetry}>Try again</button>
        </div>
      )}

      <section className="summary-row" aria-label="Kitchen summary">
        <div className="summary-item">
          <strong>{pantryItems.length}</strong>
          <span>Pantry items</span>
        </div>
        <div className="summary-item">
          <strong>{notifications.length}</strong>
          <span>Expiry reminders</span>
        </div>
        <div className="summary-item">
          <strong>{recipes.length}</strong>
          <span>Recipe ideas</span>
        </div>
      </section>

      <section className="content-grid">
        <article className="pantry-panel" id="pantry">
          <div className="section-heading">
            <div>
              <h2>Pantry</h2>
              <p>Search, filter and sort your items</p>
            </div>
            <span className="item-total">
              {filteredPantryItems.length === pantryItems.length
                ? `${pantryItems.length} items`
                : `${filteredPantryItems.length} of ${pantryItems.length} items`}
            </span>
          </div>
          {pantryItems.length > 0 && (
            <div className="pantry-controls" aria-label="Pantry filters">
              <label className="pantry-search">
                <span className="visually-hidden">Search pantry items</span>
                <Search size={15} strokeWidth={1.7} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search items"
                />
              </label>
              <label>
                <span className="visually-hidden">Filter by category</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  aria-label="Filter by category"
                >
                  {categories.map((option) => (
                    <option key={option} value={option}>{option === 'All' ? 'All categories' : option}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="visually-hidden">Filter by expiry state</span>
                <select
                  value={expiryState}
                  onChange={(event) => setExpiryState(event.target.value)}
                  aria-label="Filter by expiry state"
                >
                  {['All', 'Expired', 'Due soon', 'Later', 'No date'].map((option) => (
                    <option key={option} value={option}>{option === 'All' ? 'Any expiry state' : option}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="visually-hidden">Sort pantry items</span>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  aria-label="Sort pantry items"
                >
                  <option value="useBy">Use-by date</option>
                  <option value="name">Name</option>
                </select>
              </label>
              <button
                className="clear-filters"
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
              >
                Clear filters
              </button>
            </div>
          )}
          {isLoading ? (
            <p className="empty-note" role="status">Loading your pantry</p>
          ) : pantryItems.length === 0 ? (
            <p className="empty-note">Your pantry is empty. Add an item to get started.</p>
          ) : filteredPantryItems.length === 0 ? (
            <p className="empty-note" role="status">
              No pantry items match these filters.
              <button type="button" onClick={clearFilters}>Clear filters</button>
            </p>
          ) : (
            <div className="pantry-table" role="table" aria-label="Pantry items">
              <div className="pantry-table-head" role="row">
                <span role="columnheader">Ingredient</span>
                <span role="columnheader">Amount</span>
                <span role="columnheader">Use by</span>
                <span role="columnheader" aria-label="Actions" />
              </div>
              {filteredPantryItems.map((item) => {
                const CategoryIcon = item.category.toLowerCase() === 'dairy' ? Milk : Leaf
                const reminder = remindersByItem.get(item.id)

                return (
                  <div className="pantry-row" role="row" key={item.id}>
                    <span className="ingredient-name" role="cell">
                      <CategoryIcon size={17} strokeWidth={1.6} aria-hidden="true" />
                      <span>
                        <strong>{item.name}</strong>
                        <small>{item.category}</small>
                      </span>
                    </span>
                    <span className="ingredient-amount" role="cell">{item.amount}</span>
                    <span className={`ingredient-date${reminder && reminder.daysUntilUseBy <= 0 ? ' is-urgent' : ''}`} role="cell">
                      {reminder && reminder.daysUntilUseBy <= 0 && <span className="date-mark" aria-hidden="true" />}
                      {formatUseBy(item, reminder)}
                    </span>
                    <span className="item-actions" role="cell">
                      <button type="button" onClick={() => onEditItem(item)} aria-label={`Edit ${item.name}`}>
                        <Pencil size={15} strokeWidth={1.7} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => onDeleteItem(item)} aria-label={`Remove ${item.name}`}>
                        <Trash2 size={15} strokeWidth={1.7} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </article>

        <aside className="side-panels">
          <section className="reminders-panel" aria-labelledby="reminders-heading">
            <div className="section-heading">
              <div>
                <h2 id="reminders-heading">Use soon</h2>
                <p>Items with a date in the next 3 days</p>
              </div>
              <Bell size={17} strokeWidth={1.6} aria-hidden="true" />
            </div>
            {notifications.length === 0 ? (
              <p className="empty-note">No items due in the next 3 days</p>
            ) : (
              <ul className="reminder-list">
                {notifications.map((reminder) => (
                  <li key={reminder.itemId}>
                    <span className="reminder-dot" aria-hidden="true" />
                    <span><strong>{reminder.itemName}</strong><small>{reminder.message}</small></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="equipment-panel" id="kitchen">
            <div className="section-heading">
              <div>
                <h2>Kitchen equipment</h2>
                <p>Used to match recipe ideas</p>
              </div>
            </div>
            <div className="equipment-form">
              {equipment.map((tool) => (
                <label key={tool.name}>
                  <input
                    type="checkbox"
                    checked={tool.enabled}
                    disabled={isSavingEquipment}
                    onChange={() => toggleEquipment(tool.name)}
                  />
                  <span>{tool.name}</span>
                </label>
              ))}
              {isSavingEquipment && <span className="equipment-saving" role="status">Saving</span>}
            </div>
          </section>
        </aside>
      </section>

      <section className="recipes-section" id="recipes">
        <div className="section-heading">
          <div>
            <h2>Ideas from your pantry</h2>
            <p>Matches your ingredients and equipment</p>
          </div>
        </div>
        {recipes.length === 0 ? (
          <p className="empty-note">Add pantry items and choose your equipment to see recipe ideas</p>
        ) : (
          <div className="recipe-list">
            {recipes.map((recipe, index) => (
              <article className="recipe-row" id={`recipe-${recipe.id}`} key={recipe.id}>
                <span className="recipe-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div className="recipe-copy">
                  <h3>{recipe.name}</h3>
                  <p>{recipe.description}</p>
                  <span className="recipe-ingredients">
                    In pantry: {recipe.matchedIngredients.join(' · ')}
                  </span>
                  {recipe.missingIngredients.length > 0 && (
                    <span className="recipe-missing">
                      Also needs: {recipe.missingIngredients.join(' · ')}
                    </span>
                  )}
                  {recipe.requiredEquipment.length > 0 && (
                    <span className="recipe-tools">
                      Equipment: {recipe.requiredEquipment.join(' · ')}
                    </span>
                  )}
                </div>
                <div className="recipe-meta">
                  <span><Clock3 size={15} strokeWidth={1.6} aria-hidden="true" /> {recipe.minutes} min</span>
                  <span>{recipe.estimatedCaloriesPerServing} kcal / serving*</span>
                  <button
                    className={`favorite-button${savedRecipeIds.has(recipe.id) ? ' is-saved' : ''}`}
                    type="button"
                    aria-pressed={savedRecipeIds.has(recipe.id)}
                    disabled={isSavingFavorite}
                    onClick={() => onToggleFavorite(recipe.id, !savedRecipeIds.has(recipe.id))}
                  >
                    <Heart
                      size={14}
                      strokeWidth={1.7}
                      fill={savedRecipeIds.has(recipe.id) ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    {savedRecipeIds.has(recipe.id) ? 'Saved' : 'Save'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="nutrition-note">*Calorie counts are estimates</p>
      </section>

      <section className="saved-section" id="saved" aria-labelledby="saved-heading">
        <div className="section-heading">
          <div>
            <h2 id="saved-heading">Saved recipes</h2>
            <p>Recipes kept for another day</p>
          </div>
          <span className="item-total">{favorites.length} saved</span>
        </div>
        {favorites.length === 0 ? (
          <p className="empty-note">Save a recipe idea and it will stay here.</p>
        ) : (
          <ul className="saved-list">
            {favorites.map((favorite) => {
              const isSuggested = suggestedRecipeIds.has(favorite.recipeId)

              return (
                <li key={favorite.recipeId}>
                  {favorite.available && favorite.name ? (
                    <a href={isSuggested ? `#recipe-${favorite.recipeId}` : '#recipes'}>
                      <strong>{favorite.name}</strong>
                      <small>
                        {isSuggested
                          ? `${favorite.minutes} min · ${favorite.estimatedCaloriesPerServing} kcal / serving`
                          : 'Not suggested by your current pantry'}
                      </small>
                    </a>
                  ) : (
                    <span className="saved-missing">
                      <strong>{favorite.recipeId}</strong>
                      <small>This recipe is no longer in the catalog</small>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isSavingFavorite}
                    onClick={() => onToggleFavorite(favorite.recipeId, false)}
                    aria-label={`Remove ${favorite.name ?? favorite.recipeId} from saved recipes`}
                  >
                    <Trash2 size={14} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </main>
  )
}
