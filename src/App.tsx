import { useEffect, useState } from 'react'
import { CookingPot, Heart, LayoutDashboard, Refrigerator, Settings } from 'lucide-react'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { PantryItemForm } from './features/pantry/PantryItemForm'
import { pantryApi } from './lib/api'
import type {
  EquipmentOption,
  ExpiryNotification,
  PantryItem,
  PantryItemDraft,
  RecipeSuggestion,
  SavedRecipe,
} from './types'
import './App.css'

const navigation = [
  { label: 'Overview', href: '#overview', icon: LayoutDashboard },
  { label: 'Pantry', href: '#pantry', icon: Refrigerator },
  { label: 'Recipes', href: '#recipes', icon: CookingPot },
  { label: 'Saved', href: '#saved', icon: Heart },
  { label: 'Equipment', href: '#kitchen', icon: Settings },
]

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}

async function fetchDashboardData() {
  const [pantryItems, equipment, notifications, recipes, favorites] = await Promise.all([
    pantryApi.listPantry(),
    pantryApi.listEquipment(),
    pantryApi.listNotifications(),
    pantryApi.listRecipes(),
    pantryApi.listFavorites(),
  ])
  return { pantryItems, equipment, notifications, recipes, favorites }
}

function App() {
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([])
  const [equipment, setEquipment] = useState<EquipmentOption[]>([])
  const [notifications, setNotifications] = useState<ExpiryNotification[]>([])
  const [recipes, setRecipes] = useState<RecipeSuggestion[]>([])
  const [favorites, setFavorites] = useState<SavedRecipe[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [isSavingEquipment, setIsSavingEquipment] = useState(false)
  const [isSavingFavorite, setIsSavingFavorite] = useState(false)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingItem, setEditingItem] = useState<PantryItem | null | undefined>(undefined)

  async function refreshDashboard() {
    try {
      const data = await fetchDashboardData()
      setPantryItems(data.pantryItems)
      setEquipment(data.equipment)
      setNotifications(data.notifications)
      setRecipes(data.recipes)
      setFavorites(data.favorites)
      setPageError('')
    } catch (error: unknown) {
      setPageError(getErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    void fetchDashboardData()
      .then((data) => {
        if (!active) return
        setPantryItems(data.pantryItems)
        setEquipment(data.equipment)
        setNotifications(data.notifications)
        setRecipes(data.recipes)
        setFavorites(data.favorites)
      })
      .catch((error: unknown) => {
        if (active) setPageError(getErrorMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function saveItem(input: PantryItemDraft) {
    setFormError('')
    setIsSavingItem(true)
    try {
      if (editingItem) {
        await pantryApi.updatePantryItem(editingItem.id, input)
        setNotice('Pantry item updated')
      } else {
        await pantryApi.createPantryItem(input)
        setNotice('Pantry item added')
      }
      setEditingItem(undefined)
      await refreshDashboard()
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setIsSavingItem(false)
    }
  }

  async function deleteItem(item: PantryItem) {
    if (!window.confirm(`Remove ${item.name} from your pantry?`)) return

    try {
      await pantryApi.deletePantryItem(item.id)
      setNotice('Pantry item removed')
      await refreshDashboard()
    } catch (error: unknown) {
      setPageError(getErrorMessage(error))
    }
  }

  async function toggleFavorite(recipeId: string, shouldSave: boolean) {
    setIsSavingFavorite(true)
    try {
      if (shouldSave) {
        await pantryApi.saveFavorite(recipeId)
        setNotice('Recipe saved')
      } else {
        await pantryApi.removeFavorite(recipeId)
        setNotice('Recipe removed from saved')
      }
      setFavorites(await pantryApi.listFavorites())
    } catch (error: unknown) {
      setPageError(getErrorMessage(error))
    } finally {
      setIsSavingFavorite(false)
    }
  }

  async function saveEquipment(names: string[]) {
    setIsSavingEquipment(true)
    try {
      await pantryApi.saveEquipment(names)
      setNotice('Kitchen equipment saved')
      await refreshDashboard()
    } catch (error: unknown) {
      setPageError(getErrorMessage(error))
    } finally {
      setIsSavingEquipment(false)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Catatouille home">
          <CookingPot size={20} strokeWidth={1.7} aria-hidden="true" />
          <span>catatouille</span>
        </a>

        <p className="sidebar-label">Kitchen</p>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon }, index) => (
            <a
              className={`nav-link${index === 0 ? ' is-active' : ''}`}
              href={href}
              key={label}
              aria-current={index === 0 ? 'page' : undefined}
            >
              <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
              {label === 'Pantry' && <span className="nav-count">{pantryItems.length}</span>}
              {label === 'Saved' && <span className="nav-count">{favorites.length}</span>}
            </a>
          ))}
        </nav>

        <p className="sidebar-note">Your local pantry</p>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <span className="breadcrumb">Overview</span>
          <span className="demo-label">Saved on this server</span>
        </header>

        <DashboardPage
          pantryItems={pantryItems}
          equipment={equipment}
          notifications={notifications}
          recipes={recipes}
          favorites={favorites}
          isLoading={isLoading}
          isSavingEquipment={isSavingEquipment}
          isSavingFavorite={isSavingFavorite}
          error={pageError}
          onAddItem={() => {
            setFormError('')
            setEditingItem(null)
          }}
          onEditItem={(item) => {
            setFormError('')
            setEditingItem(item)
          }}
          onDeleteItem={(item) => void deleteItem(item)}
          onToggleFavorite={(recipeId, shouldSave) => void toggleFavorite(recipeId, shouldSave)}
          onSaveEquipment={(names) => void saveEquipment(names)}
          onRetry={() => void refreshDashboard()}
        />
        {editingItem !== undefined && (
          <PantryItemForm
            key={editingItem?.id ?? 'new'}
            item={editingItem}
            isSaving={isSavingItem}
            error={formError}
            onClose={() => setEditingItem(undefined)}
            onSubmit={(input) => void saveItem(input)}
          />
        )}
        {notice && (
          <div className="toast" role="status">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
