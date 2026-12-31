import { Bell, Clock3, Heart, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { getCategoryDisplay } from '../../lib/categories'
import { describeLeadTime, type NotificationState } from '../../lib/reminderNotifications'
import type {
  BulkRequest,
  EquipmentOption,
  ExpiryNotification,
  PantryItem,
  RecipeSuggestion,
  SavedRecipe,
  ShoppingItem,
} from '../../types'
import { ReminderSettingsForm } from '../reminders/ReminderSettingsForm'
import { PantrySelectionBar } from '../pantry/PantrySelectionBar'
import { RecipeActions } from '../recipes/RecipeActions'
import { recipeLink } from '../recipes/recipeLink'
import { RecipeIngredients } from '../recipes/RecipeIngredients'
import { ShoppingListPanel } from '../shopping/ShoppingListPanel'
import './dashboard.css'

type DashboardPageProps = {
  pantryItems: PantryItem[]
  equipment: EquipmentOption[]
  notifications: ExpiryNotification[]
  today?: string
  leadDays: number
  notificationState: NotificationState
  recipes: RecipeSuggestion[]
  favorites: SavedRecipe[]
  shoppingItems: ShoppingItem[]
  isSavingShopping: boolean
  isLoading: boolean
  isSavingEquipment: boolean
  isSavingFavorite: boolean
  isSavingReminders: boolean
  error: string
  onAddItem: () => void
  onEditItem: (item: PantryItem) => void
  onDeleteItem: (item: PantryItem) => void
  onToggleFavorite: (recipeId: string, shouldSave: boolean) => void
  selectedIds: ReadonlySet<string>
  onSelectionChange: (ids: ReadonlySet<string>) => void
  onBulkEdit: (action: BulkRequest['action'], items: PantryItem[]) => void
  onSaveEquipment: (names: string[]) => void
  onSaveLeadDays: (leadDays: number) => void
  onToggleNotifications: () => void
  onAddRecipeToList: (recipeId: string) => void
  onTogglePurchased: (item: ShoppingItem) => void
  onRemoveShoppingItem: (item: ShoppingItem) => void
  onNotice: (message: string) => void
  setupPanel?: ReactNode
  /** Left out while setup is already on the page. */
  onStartSetup?: () => void
  onRetry: () => void
  loadFailed?: boolean
  isRetrying?: boolean
  children?: ReactNode
}

function getLocalCalendarToday(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function daysBetween(date: string, today: string): number {
  const dateMilliseconds = Date.parse(`${date}T00:00:00.000Z`)
  const todayMilliseconds = Date.parse(`${today}T00:00:00.000Z`)
  return Math.round((dateMilliseconds - todayMilliseconds) / 86_400_000)
}

function parseCalendarDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function formatUseBy(item: PantryItem, reminder?: ExpiryNotification): string {
  if (reminder) return reminder.message
  if (!item.useBy) return 'No date'

  return `Use by ${new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(parseCalendarDate(item.useBy))}`
}

export function DashboardPage({
  pantryItems,
  equipment,
  notifications,
  today,
  leadDays,
  notificationState,
  recipes,
  favorites,
  shoppingItems,
  isSavingShopping,
  isLoading,
  isSavingEquipment,
  isSavingFavorite,
  isSavingReminders,
  error,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onToggleFavorite,
  selectedIds,
  onSelectionChange,
  onBulkEdit,
  onSaveEquipment,
  onSaveLeadDays,
  onToggleNotifications,
  onAddRecipeToList,
  onTogglePurchased,
  onRemoveShoppingItem,
  onNotice,
  setupPanel,
  onStartSetup,
  onRetry,
  loadFailed = false,
  isRetrying = false,
  children,
}: DashboardPageProps) {
  const remindersByItem = new Map(notifications.map((reminder) => [reminder.itemId, reminder]))
  const savedRecipeIds = new Set(favorites.map((favorite) => favorite.recipeId))
  const suggestedRecipeIds = new Set(recipes.map((recipe) => recipe.id))
  const [fallbackToday] = useState(getLocalCalendarToday)
  const referenceToday = today ?? fallbackToday
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [expiryState, setExpiryState] = useState('All')
  const [sortBy, setSortBy] = useState('useBy')

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(pantryItems.map((item) => item.category))).sort()],
    [pantryItems],
  )

  const filteredPantryItems = useMemo(() => {
    const filtered = pantryItems.filter((item) => {
      if (search && !item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) {
        return false
      }
      if (category !== 'All' && item.category !== category) return false

      if (expiryState !== 'All') {
        if (!item.useBy) {
          if (expiryState !== 'No date') return false
        } else {
          const daysUntilUseBy = daysBetween(item.useBy, referenceToday)
          if (expiryState === 'Expired' && daysUntilUseBy >= 0) return false
          if (expiryState === 'Due soon' && (daysUntilUseBy < 0 || daysUntilUseBy > leadDays)) return false
          if (expiryState === 'Later' && daysUntilUseBy <= leadDays) return false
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
  }, [category, expiryState, leadDays, pantryItems, referenceToday, search, sortBy])

  // Only what is on screen counts, so a filter can never hide an item that is about to change.
  const selectedItems = filteredPantryItems.filter((item) => selectedIds.has(item.id))

  function toggleSelected(itemId: string) {
    const next = new Set(selectedIds)
    if (!next.delete(itemId)) next.add(itemId)
    onSelectionChange(next)
  }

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
          <button type="button" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? 'Trying…' : 'Try again'}
          </button>
        </div>
      )}

      {setupPanel}

      <section className="summary-row" aria-label="Kitchen summary">
        <div className="summary-item">
          <strong>{loadFailed ? '–' : pantryItems.length}</strong>
          <span>Pantry items</span>
        </div>
        <div className="summary-item">
          <strong>{loadFailed ? '–' : notifications.length}</strong>
          <span>Expiry reminders</span>
        </div>
        <div className="summary-item">
          <strong>{loadFailed ? '–' : recipes.length}</strong>
          <span>Recipe ideas</span>
        </div>
      </section>

      <section className="content-grid">
        <article className="pantry-panel" id="pantry" aria-busy={isLoading}>
          <div className="section-heading">
            <div>
              <h2 id="pantry-heading" tabIndex={-1}>Pantry</h2>
              <p>Search, filter and sort your items</p>
            </div>
            <span className="item-total" role="status" aria-live="polite">
              {loadFailed ? '' : filteredPantryItems.length === pantryItems.length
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
          {filteredPantryItems.length > 0 && (
            <PantrySelectionBar
              selectedItems={selectedItems}
              onClear={() => onSelectionChange(new Set())}
              onBulkEdit={onBulkEdit}
            />
          )}
          {isLoading ? (
            <p className="empty-note" role="status">Loading your pantry</p>
          ) : loadFailed ? (
            <p className="empty-note">Your pantry could not be loaded</p>
          ) : pantryItems.length === 0 ? (
            <>
              <p className="empty-note">Your pantry is empty. Add an item to get started.</p>
              <div className="empty-actions">
                <button className="secondary-button" type="button" onClick={onAddItem}>Add your first item</button>
                {onStartSetup && (
                  <button className="secondary-button" type="button" onClick={onStartSetup}>
                    Use guided setup
                  </button>
                )}
              </div>
            </>
          ) : filteredPantryItems.length === 0 ? (
            <p className="empty-note" role="status">
              No pantry items match these filters.
              <button type="button" onClick={clearFilters}>Clear filters</button>
            </p>
          ) : (
            <div
              className="pantry-table"
              role="table"
              aria-label="Pantry items"
              aria-rowcount={filteredPantryItems.length + 1}
              aria-colcount={5}
            >
              <div className="pantry-table-head" role="row">
                <span className="select-cell" role="columnheader">
                  <label>
                    <input
                      type="checkbox"
                      aria-label={hasActiveFilters ? 'Select all shown items' : 'Select all items'}
                      checked={selectedItems.length === filteredPantryItems.length}
                      ref={(input) => {
                        if (input) {
                          input.indeterminate = selectedItems.length > 0
                            && selectedItems.length < filteredPantryItems.length
                        }
                      }}
                      onChange={() => onSelectionChange(new Set(
                        selectedItems.length === filteredPantryItems.length
                          ? []
                          : filteredPantryItems.map((item) => item.id),
                      ))}
                    />
                    <span className="select-all-text" aria-hidden="true">Select all</span>
                  </label>
                </span>
                <span role="columnheader">Ingredient</span>
                <span role="columnheader">Amount</span>
                <span role="columnheader">Use by</span>
                <span role="columnheader" aria-label="Actions" />
              </div>
              {filteredPantryItems.map((item) => {
                const { Icon: CategoryIcon, iconName, name: categoryLabel } = getCategoryDisplay(item.category)
                const reminder = remindersByItem.get(item.id)

                return (
                  <div className="pantry-row" role="row" key={item.id}>
                    <span className="select-cell" role="cell">
                      <label>
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.name}`}
                          checked={selectedIds.has(item.id)}
                          onChange={() => toggleSelected(item.id)}
                        />
                      </label>
                    </span>
                    <span className="ingredient-name" role="cell">
                      <CategoryIcon
                        size={17}
                        strokeWidth={1.6}
                        aria-hidden="true"
                        data-category-icon={iconName}
                      />
                      <span>
                        <strong>{item.name}</strong>
                        <small>{categoryLabel}</small>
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
                <p>Items past their date or due {describeLeadTime(leadDays)}</p>
              </div>
              <Bell size={17} strokeWidth={1.6} aria-hidden="true" />
            </div>
            {notifications.length === 0 ? (
              <p className="empty-note">
                {loadFailed ? 'Your reminders could not be loaded' : `No items due ${describeLeadTime(leadDays)}`}
              </p>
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
            <ReminderSettingsForm
              leadDays={leadDays}
              undatedCount={pantryItems.filter((item) => item.useBy === null).length}
              notificationState={notificationState}
              isSaving={isSavingReminders || isLoading || loadFailed}
              onSaveLeadDays={onSaveLeadDays}
              onToggleNotifications={onToggleNotifications}
            />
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
            <p>Best pantry matches first, favoring food that is due soon</p>
          </div>
        </div>
        {recipes.length === 0 ? (
          <>
            <p className="empty-note">
              {loadFailed
                ? 'Recipe ideas could not be loaded'
                : isLoading
                  ? 'Loading recipe ideas'
                  : pantryItems.length === 0
                    ? 'Add pantry items and choose your equipment to see recipe ideas'
                    : 'No recipe uses your pantry items and equipment yet'}
            </p>
            {!loadFailed && !isLoading && (
              <div className="empty-actions">
                <button className="secondary-button" type="button" onClick={onAddItem}>Add a pantry item</button>
                <a href="#kitchen">Choose your equipment</a>
              </div>
            )}
          </>
        ) : (
          <div className="recipe-list">
            {recipes.map((recipe, index) => (
              <article className="recipe-row" key={recipe.id}>
                <span className="recipe-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div className="recipe-copy">
                  <h3>{recipe.name}</h3>
                  <p>{recipe.description}</p>
                  <RecipeIngredients recipe={recipe} />
                  {recipe.requiredEquipment.length > 0 && (
                    <span className="recipe-tools">
                      Equipment: {recipe.requiredEquipment.join(' · ')}
                    </span>
                  )}
                  <div className="recipe-actions">
                    <a
                      className="secondary-button"
                      href={recipeLink(recipe.id)}
                      aria-label={`View recipe for ${recipe.name}`}
                    >
                      View recipe
                    </a>
                    {recipe.missingIngredients.length > 0 && (
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={isSavingShopping}
                        onClick={() => onAddRecipeToList(recipe.id)}
                        aria-label={`Add missing ingredients for ${recipe.name} to shopping list`}
                      >
                        Add missing to list
                      </button>
                    )}
                    <RecipeActions recipe={recipe} onNotice={onNotice} />
                  </div>
                </div>
                <div className="recipe-meta">
                  <span><Clock3 size={15} strokeWidth={1.6} aria-hidden="true" /> {recipe.minutes} min</span>
                  <span>Serves {recipe.servings}</span>
                  <span>About {recipe.estimatedCaloriesPerServing} kcal / serving*</span>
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
        <p className="nutrition-note">*Approximate, calculated from typical values for the listed quantities. Check that you have enough: pantry amounts are not compared with the recipe.</p>
      </section>

      <section className="saved-section" id="saved" aria-labelledby="saved-heading">
        <div className="section-heading">
          <div>
            <h2 id="saved-heading">Saved recipes</h2>
            <p>Recipes kept for another day</p>
          </div>
          {!loadFailed && <span className="item-total">{favorites.length} saved</span>}
        </div>
        {favorites.length === 0 ? (
          <p className="empty-note">
            {isLoading
              ? 'Loading your saved recipes'
              : loadFailed
                ? 'Your saved recipes could not be loaded'
                : 'Save a recipe idea and it will stay here.'}
          </p>
        ) : (
          <ul className="saved-list">
            {favorites.map((favorite) => {
              const isSuggested = suggestedRecipeIds.has(favorite.recipeId)

              return (
                <li key={favorite.recipeId}>
                  {favorite.available && favorite.name ? (
                    <a href={recipeLink(favorite.recipeId)}>
                      <strong>{favorite.name}</strong>
                      <small>
                        {isSuggested
                          ? `${favorite.minutes} min · about ${favorite.estimatedCaloriesPerServing} kcal / serving`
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

      <ShoppingListPanel
        items={shoppingItems}
        isSaving={isSavingShopping}
        isLoading={isLoading}
        loadFailed={loadFailed}
        onTogglePurchased={onTogglePurchased}
        onRemove={onRemoveShoppingItem}
      />

      {children}
    </main>
  )
}
