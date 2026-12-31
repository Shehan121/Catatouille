import { useEffect, useRef, useState } from 'react'
import { CookingPot, Heart, LayoutDashboard, Refrigerator, Settings, ShoppingBasket } from 'lucide-react'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { PantryDataPanel } from './features/data/PantryDataPanel'
import { HistoryPanel } from './features/history/HistoryPanel'
import { OfflineBanner } from './features/offline/OfflineBanner'
import { BulkRemoveDialog, BulkUpdateDialog, type BulkReport } from './features/pantry/BulkDialogs'
import { PantryItemForm } from './features/pantry/PantryItemForm'
import { RemoveItemDialog, type RemovalChoice } from './features/pantry/RemoveItemDialog'
import { RecipeDetailDialog } from './features/recipes/RecipeDetailDialog'
import { useOpenRecipe } from './features/recipes/recipeLink'
import { SetupPanel } from './features/setup/SetupPanel'
import { readSetupRecord, saveSetupRecord, type SetupRecord } from './features/setup/setupRecord'
import { ApiError, pantryApi } from './lib/api'
import { getDeviceToday, getReminders, saveOfflineCopy, type OfflineCopy } from './lib/offlineCopy'
import {
  deliverReminders,
  disableNotifications,
  enableNotifications,
  getNotificationState,
} from './lib/reminderNotifications'
import type {
  AddRecipeSummary,
  BulkRequest,
  DashboardData,
  EquipmentOption,
  ExpiryNotification,
  HistoryEntry,
  PantryItem,
  PantryItemDraft,
  RecipeSuggestion,
  SavedRecipe,
  ShoppingItem,
} from './types'
import './App.css'
import './touch.css'

const navigation = [
  { label: 'Overview', href: '#overview', icon: LayoutDashboard },
  { label: 'Pantry', href: '#pantry', icon: Refrigerator },
  { label: 'Recipes', href: '#recipes', icon: CookingPot },
  { label: 'Saved', href: '#saved', icon: Heart },
  { label: 'Shopping', href: '#shopping', icon: ShoppingBasket },
  { label: 'Equipment', href: '#kitchen', icon: Settings },
]

type PageError = { message: string; retry: () => void }

const reminderCheckInterval = 15 * 60 * 1000
const reconnectInterval = 20 * 1000

function getErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Something went wrong'
  if (error instanceof ApiError && error.issues.length > 0) {
    const details = error.issues.map((issue) => (issue.field ? `${issue.field}: ${issue.message}` : issue.message))
    return `${error.message}. ${details.join('. ')}`
  }
  return error.message
}

async function fetchDashboardData(): Promise<DashboardData> {
  const [
    pantryItems,
    equipment,
    notificationFeed,
    reminderSettings,
    recipes,
    shoppingItems,
    history,
    favorites,
  ] = await Promise.all([
    pantryApi.listPantry(),
    pantryApi.listEquipment(),
    pantryApi.listNotificationFeed(),
    pantryApi.getReminderSettings(),
    pantryApi.listRecipes(),
    pantryApi.listShoppingItems(),
    pantryApi.listHistory(),
    pantryApi.listFavorites(),
  ])
  return {
    pantryItems,
    equipment,
    notifications: notificationFeed.notifications,
    today: notificationFeed.today,
    reminderSettings,
    recipes,
    shoppingItems,
    history,
    favorites,
  }
}

function describeAddedRecipe({ added, combined, alreadyListed }: AddRecipeSummary): string {
  if (added + combined > 0) {
    const total = added + combined
    const combinedNote = combined > 0 ? `, ${combined} combined with items already listed` : ''
    return `${total} ${total === 1 ? 'ingredient' : 'ingredients'} added to your shopping list${combinedNote}`
  }
  return alreadyListed > 0
    ? 'This recipe is already on your shopping list. Its amounts were not changed'
    : 'Your pantry already has everything for this recipe'
}

function describeBulkChange(change: BulkRequest, count: number): string {
  const items = `${count} ${count === 1 ? 'item' : 'items'}`
  if (change.action === 'update') return `${items} updated`
  if (change.outcome === null) return `${items} removed`
  return `${items} recorded as ${change.outcome === 'consumed' ? 'used' : 'thrown away'}`
}

type AppProps = {
  email: string
  /** Shown right away when the server could not be reached. */
  offlineCopy: OfflineCopy | null
  onSignOut: () => Promise<void>
}

function App({ email, offlineCopy, onSignOut }: AppProps) {
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([])
  const [equipment, setEquipment] = useState<EquipmentOption[]>([])
  const [notifications, setNotifications] = useState<ExpiryNotification[]>([])
  const [today, setToday] = useState<string | undefined>(undefined)
  const [leadDays, setLeadDays] = useState(3)
  const [notificationState, setNotificationState] = useState(getNotificationState)
  const [recipes, setRecipes] = useState<RecipeSuggestion[]>([])
  const [favorites, setFavorites] = useState<SavedRecipe[]>([])
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([])
  const [isSavingShopping, setIsSavingShopping] = useState(false)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [isSavingEquipment, setIsSavingEquipment] = useState(false)
  const [isSavingFavorite, setIsSavingFavorite] = useState(false)
  const [isSavingReminders, setIsSavingReminders] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [pageError, setPageError] = useState<PageError | null>(null)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingItem, setEditingItem] = useState<PantryItem | null | undefined>(undefined)
  const [removingItem, setRemovingItem] = useState<PantryItem | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const [bulkEdit, setBulkEdit] = useState<{ action: BulkRequest['action']; items: PantryItem[] } | null>(null)
  const [isSavingBulk, setIsSavingBulk] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const [bulkReport, setBulkReport] = useState<BulkReport | null>(null)
  const [setupRecord, setSetupRecord] = useState(readSetupRecord)
  const [isSetupOpen, setIsSetupOpen] = useState(false)
  const [isSavingSetup, setIsSavingSetup] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [openRecipeId, closeRecipe] = useOpenRecipe()
  const [isOffline, setIsOffline] = useState(offlineCopy !== null)
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null)
  // For handlers that outlive a render. Set together with the state of the same name.
  const isOfflineRef = useRef(offlineCopy !== null)
  const hasLoadedRef = useRef(false)
  const latestRefresh = useRef(0)
  // State updates arrive too late to stop a fast second click, so track this in a ref.
  const inFlight = useRef(new Set<string>())

  function showData(data: DashboardData, savedAt: string) {
    setPantryItems(data.pantryItems)
    setEquipment(data.equipment)
    setNotifications(data.notifications)
    setToday(data.today)
    setLeadDays(data.reminderSettings.leadDays)
    setRecipes(data.recipes)
    setFavorites(data.favorites)
    setShoppingItems(data.shoppingItems)
    setHistory(data.history)
    setConfirmedAt(savedAt)
    hasLoadedRef.current = true
    setHasLoaded(true)
  }

  function changeConnection(isNowOffline: boolean) {
    if (isOfflineRef.current && !isNowOffline) setNotice('Connected again. Your pantry is up to date')
    isOfflineRef.current = isNowOffline
    setIsOffline(isNowOffline)
  }

  /** Loads everything again. Only the newest request may update the page. */
  async function refreshDashboard(onError: (error: unknown) => void) {
    const refresh = ++latestRefresh.current
    try {
      const data = await fetchDashboardData()
      if (refresh !== latestRefresh.current) return
      const now = new Date()
      showData(data, now.toISOString())
      saveOfflineCopy(email, data, now)
      changeConnection(false)
      setPageError(null)
    } catch (error: unknown) {
      if (refresh !== latestRefresh.current) return
      if (error instanceof ApiError && error.kind === 'connection') changeConnection(true)
      onError(error)
    } finally {
      if (refresh === latestRefresh.current) {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    }
  }

  function retryLoading() {
    setIsRefreshing(true)
    void refreshDashboard(showLoadError)
  }

  function showLoadError(error: unknown) {
    // The offline banner already explains this, and what is on the page is still useful.
    if (hasLoadedRef.current && isOfflineRef.current) return
    setPageError({ message: getErrorMessage(error), retry: retryLoading })
  }

  /** Shows a confirmed change at once, then reloads what the server derives from it. */
  function applyChange(message: string, change: () => void) {
    // A refresh that started before this change would bring the old data back.
    latestRefresh.current += 1
    change()
    setNotice(message)
    setPageError(null)
    void refreshDashboard((error) => {
      setPageError({
        message: `Your change was saved, but the page could not be updated. ${getErrorMessage(error)}`,
        retry: retryLoading,
      })
    })
  }

  /** After a failed change the server may still have applied it, so show what it has now. */
  function resyncQuietly() {
    void refreshDashboard((error) => {
      if (!hasLoaded) showLoadError(error)
    })
  }

  async function runOnce(key: string, work: () => Promise<void>) {
    if (inFlight.current.has(key)) return
    inFlight.current.add(key)
    try {
      await work()
    } finally {
      inFlight.current.delete(key)
    }
  }

  useEffect(() => {
    const firstLoad = window.setTimeout(() => {
      if (offlineCopy) {
        const { data, savedAt } = offlineCopy
        const today = getDeviceToday()
        const reminders = getReminders(data.pantryItems, data.reminderSettings.leadDays, today)
        showData({ ...data, today, notifications: reminders }, savedAt)
        setIsLoading(false)
      }
      void refreshDashboard(showLoadError)
    })
    return () => {
      window.clearTimeout(firstLoad)
      latestRefresh.current += 1
    }
    // Runs once: later refreshes are started by the actions below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    function goOffline() {
      changeConnection(true)
    }
    window.addEventListener('offline', goOffline)
    return () => window.removeEventListener('offline', goOffline)
  }, [])

  useEffect(() => {
    if (!isOffline) return
    let isChecking = false
    async function reconnect() {
      if (isChecking || !navigator.onLine || document.hidden) return
      isChecking = true
      try {
        // One small request, so an unreachable server is not asked for everything each time.
        await pantryApi.getSession()
        await refreshDashboard(showLoadError)
      } catch {
        // Still out of reach. The banner stays and the next check tries again.
      } finally {
        isChecking = false
      }
    }
    const check = () => void reconnect()
    const timer = window.setInterval(check, reconnectInterval)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
    // The account never changes while this is on the page, so refreshing always means the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOffline])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const refresh = latestRefresh.current
      void pantryApi.listNotificationFeed()
        .then((latest) => {
          // A change or reload since this check started has newer data.
          if (refresh !== latestRefresh.current) return
          setNotifications(latest.notifications)
          setToday(latest.today)
        })
        .catch((error: unknown) => {
          // A missed background check is not worth interrupting the user; the next one retries.
          console.warn('Unable to refresh expiry reminders', error)
        })
    }, reminderCheckInterval)

    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (notificationState !== 'on') return
    function deliver() {
      void deliverReminders(notifications).catch((error: unknown) => {
        setPageError({
          message: `Unable to show a reminder notification. ${getErrorMessage(error)}`,
          retry: () => {
            setPageError(null)
            deliver()
          },
        })
      })
    }
    deliver()
  }, [notifications, notificationState])

  async function toggleNotifications() {
    try {
      setNotificationState(notificationState === 'on'
        ? disableNotifications()
        : await enableNotifications())
      setPageError(null)
    } catch (error: unknown) {
      setPageError({
        message: `Your notification setting was not changed. ${getErrorMessage(error)}`,
        retry: () => void toggleNotifications(),
      })
    }
  }

  function saveLeadDays(nextLeadDays: number) {
    return runOnce('reminders', async () => {
      setIsSavingReminders(true)
      try {
        const saved = await pantryApi.saveReminderSettings({ leadDays: nextLeadDays })
        applyChange('Reminder settings saved', () => setLeadDays(saved.leadDays))
      } catch (error: unknown) {
        setPageError({
          message: `Your reminder setting was not saved. ${getErrorMessage(error)}`,
          retry: () => void saveLeadDays(nextLeadDays),
        })
      } finally {
        setIsSavingReminders(false)
      }
    })
  }

  function saveItem(input: PantryItemDraft) {
    return runOnce('item', async () => {
      setFormError('')
      setIsSavingItem(true)
      try {
        const saved = editingItem
          ? await pantryApi.updatePantryItem(editingItem.id, input)
          : await pantryApi.createPantryItem(input)
        applyChange(editingItem ? 'Pantry item updated' : 'Pantry item added', () => {
          setPantryItems((items) => [...items.filter((item) => item.id !== saved.id), saved])
        })
        setEditingItem(undefined)
      } catch (error: unknown) {
        setFormError(getErrorMessage(error))
        resyncQuietly()
      } finally {
        setIsSavingItem(false)
      }
    })
  }

  function toggleFavorite(recipeId: string, shouldSave: boolean) {
    return runOnce('favorite', async () => {
      setIsSavingFavorite(true)
      try {
        const saved = shouldSave ? await pantryApi.saveFavorite(recipeId) : null
        if (!saved) await pantryApi.removeFavorite(recipeId)
        applyChange(saved ? 'Recipe saved' : 'Recipe removed from saved', () => {
          setFavorites((favorites) => {
            const others = favorites.filter((favorite) => favorite.recipeId !== recipeId)
            return saved ? [saved, ...others] : others
          })
        })
      } catch (error: unknown) {
        setPageError({
          message: `Your saved recipes were not updated. ${getErrorMessage(error)}`,
          retry: () => void toggleFavorite(recipeId, shouldSave),
        })
      } finally {
        setIsSavingFavorite(false)
      }
    })
  }

  function removeItem(item: PantryItem, choice: RemovalChoice) {
    return runOnce('remove', async () => {
      setRemoveError('')
      setIsRemoving(true)
      try {
        const entry = choice === 'unrecorded' ? null : await pantryApi.recordOutcome(item.id, choice)
        if (!entry) await pantryApi.deletePantryItem(item.id)

        const message = choice === 'unrecorded'
          ? 'Pantry item removed'
          : `${item.name} recorded as ${choice === 'consumed' ? 'used' : 'thrown away'}`
        applyChange(message, () => {
          setPantryItems((items) => items.filter((other) => other.id !== item.id))
          setNotifications((reminders) => reminders.filter((reminder) => reminder.itemId !== item.id))
          if (entry) setHistory((entries) => [entry, ...entries.filter((other) => other.id !== entry.id)])
        })
        setRemovingItem(null)
      } catch (error: unknown) {
        setRemoveError(getErrorMessage(error))
        resyncQuietly()
      } finally {
        setIsRemoving(false)
      }
    })
  }

  function openBulkEdit(action: BulkRequest['action'], items: PantryItem[]) {
    setBulkError('')
    setBulkReport(null)
    setBulkEdit({ action, items })
  }

  function changeSelected(items: PantryItem[], change: BulkRequest) {
    return runOnce('bulk', async () => {
      setBulkError('')
      setIsSavingBulk(true)
      try {
        const { succeeded, failed } = await pantryApi.changeManyItems(change)
        const message = describeBulkChange(change, succeeded.length)
        const changed = new Set(succeeded)
        applyChange(message, () => {
          setPantryItems((current) => change.action === 'remove'
            ? current.filter((item) => !changed.has(item.id))
            : current.map((item) => (changed.has(item.id) ? { ...item, ...change.changes } : item)))
          if (change.action === 'remove') {
            setNotifications((reminders) => reminders.filter((reminder) => !changed.has(reminder.itemId)))
          }
          setSelectedIds(new Set())
        })
        if (failed.length === 0) {
          setBulkEdit(null)
          return
        }
        // The dialog reports both halves, so a toast would only repeat the good one.
        setNotice('')
        const names = new Map(items.map((item) => [item.id, item.name]))
        setBulkReport({
          message,
          failures: failed.map(({ id, reason }) => ({
            id,
            name: names.get(id) ?? 'Unknown item',
            reason: reason === 'conflict'
              ? 'already recorded with a different outcome'
              : 'no longer in your pantry',
          })),
        })
      } catch (error: unknown) {
        setBulkError(getErrorMessage(error))
        resyncQuietly()
      } finally {
        setIsSavingBulk(false)
      }
    })
  }

  function closeSetup(record: SetupRecord) {
    saveSetupRecord(record)
    setSetupRecord(record)
    setSetupError('')
    setIsSetupOpen(false)
    // The button that was pressed is gone now.
    window.setTimeout(() => document.getElementById('pantry-heading')?.focus())
  }

  function finishSetup(enabledTools: string[], items: PantryItemDraft[]) {
    return runOnce('setup', async () => {
      setSetupError('')
      setIsSavingSetup(true)
      try {
        // An import saves everything or nothing, and skipping duplicates makes a retry safe.
        const { importedCount } = await pantryApi.importPantry(JSON.stringify({
          format: 'catatouille-pantry',
          version: 1,
          items,
          equipment: enabledTools,
        }), 'skip')
        const added = importedCount === 0
          ? ''
          : `, with ${importedCount} ${importedCount === 1 ? 'item' : 'items'} added`
        applyChange(`Your kitchen is set up${added}`, () => {
          setEquipment((tools) => tools.map((tool) => ({ ...tool, enabled: enabledTools.includes(tool.name) })))
        })
        closeSetup('completed')
      } catch (error: unknown) {
        setSetupError(`Your setup was not saved. ${getErrorMessage(error)}`)
        resyncQuietly()
      } finally {
        setIsSavingSetup(false)
      }
    })
  }

  function changeShoppingList(failure: string, work: () => Promise<void>) {
    return runOnce('shopping', async () => {
      setIsSavingShopping(true)
      try {
        await work()
      } catch (error: unknown) {
        setPageError({
          message: `${failure} ${getErrorMessage(error)}`,
          retry: () => void changeShoppingList(failure, work),
        })
      } finally {
        setIsSavingShopping(false)
      }
    })
  }

  function addRecipeToShoppingList(recipeId: string, servings?: number) {
    return changeShoppingList('Your shopping list was not updated.', async () => {
      const { items, summary } = await pantryApi.addRecipeToShoppingList(recipeId, servings)
      applyChange(describeAddedRecipe(summary), () => setShoppingItems(items))
    })
  }

  function togglePurchased(item: ShoppingItem) {
    return changeShoppingList(`${item.name} was not updated.`, async () => {
      const items = await pantryApi.setShoppingItemPurchased(item.id, !item.purchased)
      applyChange(
        `${item.name} marked as ${item.purchased ? 'not purchased' : 'purchased'}`,
        () => setShoppingItems(items),
      )
    })
  }

  function removeShoppingItem(item: ShoppingItem) {
    return changeShoppingList(`${item.name} was not removed.`, async () => {
      try {
        await pantryApi.deleteShoppingItem(item.id)
      } catch (error: unknown) {
        // Already gone, for example when an earlier attempt worked but its answer was lost.
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
      applyChange(`${item.name} removed from your shopping list`, () => {
        setShoppingItems((items) => items.filter((other) => other.id !== item.id))
      })
    })
  }

  function signOut() {
    return runOnce('sign-out', async () => {
      try {
        await onSignOut()
      } catch (error: unknown) {
        setPageError({
          message: `You are still signed in. ${getErrorMessage(error)}`,
          retry: () => void signOut(),
        })
      }
    })
  }

  function saveEquipment(names: string[]) {
    return runOnce('equipment', async () => {
      setIsSavingEquipment(true)
      try {
        const saved = await pantryApi.saveEquipment(names)
        applyChange('Kitchen equipment saved', () => setEquipment(saved))
      } catch (error: unknown) {
        setPageError({
          message: `Your equipment was not saved. ${getErrorMessage(error)}`,
          retry: () => void saveEquipment(names),
        })
      } finally {
        setIsSavingEquipment(false)
      }
    })
  }

  const isNewKitchen = hasLoaded && pantryItems.length === 0 && history.length === 0
  const showsSetup = isSetupOpen || (setupRecord === null && isNewKitchen)

  return (
    <div className="app-shell">
      <a className="skip-link" href="#overview">Skip to main content</a>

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
              {label === 'Pantry' && <span className="nav-count">{hasLoaded ? pantryItems.length : ''}</span>}
              {label === 'Saved' && <span className="nav-count">{hasLoaded ? favorites.length : ''}</span>}
            </a>
          ))}
        </nav>

        <p className="sidebar-note">Your household’s pantry</p>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <span className="breadcrumb">Overview</span>
          <span className="account-status">
            <span className="demo-label" title={email}>{email}</span>
            <button className="sign-out" type="button" onClick={() => void signOut()}>Sign out</button>
          </span>
        </header>

        {isOffline && hasLoaded && (
          <OfflineBanner confirmedAt={confirmedAt} isChecking={isRefreshing} onReconnect={retryLoading} />
        )}

        <DashboardPage
          pantryItems={pantryItems}
          equipment={equipment}
          notifications={notifications}
          today={today}
          leadDays={leadDays}
          notificationState={notificationState}
          recipes={recipes}
          favorites={favorites}
          shoppingItems={shoppingItems}
          isSavingShopping={isSavingShopping}
          isLoading={isLoading}
          isSavingEquipment={isSavingEquipment}
          isSavingFavorite={isSavingFavorite}
          isSavingReminders={isSavingReminders}
          error={pageError?.message ?? ''}
          loadFailed={!hasLoaded && !isLoading}
          isRetrying={isRefreshing || isSavingEquipment || isSavingReminders || isSavingShopping || isSavingFavorite}
          onAddItem={() => {
            setFormError('')
            setEditingItem(null)
          }}
          onEditItem={(item) => {
            setFormError('')
            setEditingItem(item)
          }}
          onToggleFavorite={(recipeId, shouldSave) => void toggleFavorite(recipeId, shouldSave)}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onBulkEdit={openBulkEdit}
          onDeleteItem={(item) => {
            setRemoveError('')
            setRemovingItem(item)
          }}
          onSaveEquipment={(names) => void saveEquipment(names)}
          onSaveLeadDays={(days) => void saveLeadDays(days)}
          onToggleNotifications={() => void toggleNotifications()}
          onAddRecipeToList={(recipeId) => void addRecipeToShoppingList(recipeId)}
          onTogglePurchased={(item) => void togglePurchased(item)}
          onRemoveShoppingItem={(item) => void removeShoppingItem(item)}
          onNotice={setNotice}
          setupPanel={showsSetup && (
            <SetupPanel
              equipment={equipment}
              isOpen={isSetupOpen}
              isSaving={isSavingSetup}
              error={setupError}
              onOpen={() => setIsSetupOpen(true)}
              onDismiss={() => closeSetup('dismissed')}
              onFinish={(enabledTools, items) => void finishSetup(enabledTools, items)}
            />
          )}
          onStartSetup={showsSetup ? undefined : () => setIsSetupOpen(true)}
          onRetry={() => pageError?.retry()}
        >
          <HistoryPanel
            history={history}
            emptyMessage={hasLoaded
              ? 'Nothing recorded yet. When you remove an item, say whether you used it or threw it away.'
              : isLoading ? 'Loading your food history' : 'Your food history could not be loaded'}
          />
          <PantryDataPanel
            onImported={(message) => {
              applyChange(message, () => {})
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
        {openRecipeId !== null && (
          <RecipeDetailDialog
            key={openRecipeId}
            recipeId={openRecipeId}
            equipment={equipment}
            notice={notice}
            error={pageError?.message ?? ''}
            isSavingShopping={isSavingShopping}
            onAddToList={(recipeId, servings) => void addRecipeToShoppingList(recipeId, servings)}
            onClose={closeRecipe}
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
        {bulkEdit?.action === 'remove' && (
          <BulkRemoveDialog
            items={bulkEdit.items}
            isSaving={isSavingBulk}
            error={bulkError}
            report={bulkReport}
            onClose={() => setBulkEdit(null)}
            onSubmit={(change) => void changeSelected(bulkEdit.items, change)}
          />
        )}
        {bulkEdit?.action === 'update' && (
          <BulkUpdateDialog
            items={bulkEdit.items}
            isSaving={isSavingBulk}
            error={bulkError}
            report={bulkReport}
            onClose={() => setBulkEdit(null)}
            onSubmit={(change) => void changeSelected(bulkEdit.items, change)}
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
