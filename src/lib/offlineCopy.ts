import type { DashboardData, ExpiryNotification, PantryItem, RecipeDetail } from '../types'

const copyKey = 'catatouille.copy'
const recipeKey = (recipeId: string) => `catatouille.recipe.${recipeId}`

/** What the server said last, for looking things up without a connection. Never sent back. */
export type OfflineCopy = {
  email: string
  savedAt: string
  data: DashboardData
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error: unknown) {
    // Usually a full storage. An old copy would be mistaken for this one.
    localStorage.removeItem(key)
    console.warn('Unable to keep an offline copy', error)
  }
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch (error: unknown) {
    console.warn('Unable to read the offline copy', error)
    return null
  }
}

export function saveOfflineCopy(email: string, data: DashboardData, now = new Date()): void {
  save(copyKey, { email, savedAt: now.toISOString(), data } satisfies OfflineCopy)
}

export function readOfflineCopy(): OfflineCopy | null {
  const copy = read<OfflineCopy>(copyKey)
  return copy && typeof copy.email === 'string' && Array.isArray(copy.data?.pantryItems) ? copy : null
}

export function saveRecipeCopy(recipe: RecipeDetail): void {
  save(recipeKey(recipe.id), recipe)
}

export function readRecipeCopy(recipeId: string): RecipeDetail | null {
  return read<RecipeDetail>(recipeKey(recipeId))
}

export function getDeviceToday(now = new Date()): string {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

/**
 * The same as getExpiryNotifications in server/src/services.ts. The reminders in a copy
 * say "Use tomorrow" as of the day it was made, so they are worked out again.
 */
export function getReminders(items: PantryItem[], leadDays: number, today: string): ExpiryNotification[] {
  return items
    .flatMap((item) => (item.useBy === null ? [] : [{
      itemId: item.id,
      itemName: item.name,
      useBy: item.useBy,
      daysUntilUseBy: Math.round((Date.parse(item.useBy) - Date.parse(today)) / 86_400_000),
    }]))
    .filter(({ daysUntilUseBy }) => daysUntilUseBy <= leadDays)
    .sort((left, right) => left.daysUntilUseBy - right.daysUntilUseBy)
    .map((reminder) => ({ ...reminder, message: describeDays(reminder.daysUntilUseBy) }))
}

function describeDays(days: number): string {
  if (days < 0) return 'Past its use-by date'
  if (days === 0) return 'Use today'
  return days === 1 ? 'Use tomorrow' : `Use in ${days} days`
}
