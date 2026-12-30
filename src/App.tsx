import { useEffect, useState } from 'react'
import { CookingPot, LayoutDashboard, Refrigerator, Settings } from 'lucide-react'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { PantryDataPanel } from './features/data/PantryDataPanel'
import { HistoryPanel } from './features/history/HistoryPanel'
import { PantryItemForm } from './features/pantry/PantryItemForm'
import { RemoveItemDialog, type RemovalChoice } from './features/pantry/RemoveItemDialog'
import { pantryApi } from './lib/api'
import type {
  EquipmentOption,
  ExpiryNotification,
  HistoryEntry,
  PantryItem,
  PantryItemDraft,
  RecipeSuggestion,
} from './types'
import './App.css'

const navigation = [
  { label: 'Overview', href: '#overview', icon: LayoutDashboard },
  { label: 'Pantry', href: '#pantry', icon: Refrigerator },
  { label: 'Recipes', href: '#recipes', icon: CookingPot },
  { label: 'Equipment', href: '#kitchen', icon: Settings },
]

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}

async function fetchDashboardData() {
  const [pantryItems, equipment, notifications, recipes, history] = await Promise.all([
    pantryApi.listPantry(),
    pantryApi.listEquipment(),
    pantryApi.listNotifications(),
    pantryApi.listRecipes(),
    pantryApi.listHistory(),
  ])
  return { pantryItems, equipment, notifications, recipes, history }
}

function App() {
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([])
  const [equipment, setEquipment] = useState<EquipmentOption[]>([])
  const [notifications, setNotifications] = useState<ExpiryNotification[]>([])
  const [recipes, setRecipes] = useState<RecipeSuggestion[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [isSavingEquipment, setIsSavingEquipment] = useState(false)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingItem, setEditingItem] = useState<PantryItem | null | undefined>(undefined)
  const [removingItem, setRemovingItem] = useState<PantryItem | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')

  async function refreshDashboard() {
    try {
      const data = await fetchDashboardData()
      setPantryItems(data.pantryItems)
      setEquipment(data.equipment)
      setNotifications(data.notifications)
      setRecipes(data.recipes)
      setHistory(data.history)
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
        setHistory(data.history)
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

  async function removeItem(item: PantryItem, choice: RemovalChoice) {
    setRemoveError('')
    setIsRemoving(true)
    try {
      if (choice === 'unrecorded') {
        await pantryApi.deletePantryItem(item.id)
        setNotice('Pantry item removed')
      } else {
        await pantryApi.recordOutcome(item.id, choice)
        setNotice(choice === 'consumed' ? `${item.name} recorded as used` : `${item.name} recorded as thrown away`)
      }
      setRemovingItem(null)
      await refreshDashboard()
    } catch (error: unknown) {
      setRemoveError(getErrorMessage(error))
    } finally {
      setIsRemoving(false)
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
          isLoading={isLoading}
          isSavingEquipment={isSavingEquipment}
          error={pageError}
          onAddItem={() => {
            setFormError('')
            setEditingItem(null)
          }}
          onEditItem={(item) => {
            setFormError('')
            setEditingItem(item)
          }}
          onDeleteItem={(item) => {
            setRemoveError('')
            setRemovingItem(item)
          }}
          onSaveEquipment={(names) => void saveEquipment(names)}
          onRetry={() => void refreshDashboard()}
        >
          <HistoryPanel
            history={history}
            emptyMessage="Nothing recorded yet. When you remove an item, say whether you used it or threw it away."
          />
          <PantryDataPanel
            onImported={(message) => {
              setNotice(message)
              void refreshDashboard()
            }}
          />
        </DashboardPage>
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
        {removingItem && (
          <RemoveItemDialog
            item={removingItem}
            isSaving={isRemoving}
            error={removeError}
            onClose={() => setRemovingItem(null)}
            onChoose={(choice) => void removeItem(removingItem, choice)}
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
