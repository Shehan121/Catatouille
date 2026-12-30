import type { ExpiryNotification } from '../types'

export type NotificationState = 'unsupported' | 'blocked' | 'off' | 'on'

const enabledKey = 'catatouille.notifications.enabled'
const deliveredKey = 'catatouille.notifications.delivered'
const deliveredRetentionDays = 90

function reminderKey(reminder: ExpiryNotification): string {
  return `${reminder.itemId}:${reminder.useBy}`
}

/** Each item and date is announced once, so a changed date counts as a new reminder. */
export function selectUndelivered(
  reminders: ExpiryNotification[],
  delivered: string[],
): ExpiryNotification[] {
  const known = new Set(delivered)
  return reminders.filter((reminder) => !known.has(reminderKey(reminder)))
}

/**
 * Forgets old deliveries so storage stays small. Anything still listed is kept however
 * old it is, otherwise a long-expired item would be announced again.
 */
export function recordDelivered(
  reminders: ExpiryNotification[],
  delivered: string[],
  now = new Date(),
): string[] {
  const cutoff = new Date(now.getTime() - deliveredRetentionDays * 86_400_000)
    .toISOString()
    .slice(0, 10)
  const listed = reminders.map(reminderKey)
  const recent = delivered.filter((key) => key.slice(-10) >= cutoff)
  return [...new Set([...listed, ...recent])]
}

export function describeLeadTime(leadDays: number): string {
  if (leadDays === 0) return 'today'
  return leadDays === 1 ? 'by tomorrow' : `in the next ${leadDays} days`
}

export function describeReminders(reminders: ExpiryNotification[]): { title: string; body: string } {
  if (reminders.length === 1) {
    return { title: reminders[0].itemName, body: reminders[0].message }
  }
  const lines = reminders.slice(0, 4).map((item) => `${item.itemName}: ${item.message}`)
  if (reminders.length > 4) lines.push(`and ${reminders.length - 4} more`)
  return { title: `${reminders.length} pantry items need attention`, body: lines.join('\n') }
}

function readDelivered(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(deliveredKey) ?? '[]')
    return Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : []
  } catch (error: unknown) {
    if (error instanceof SyntaxError) return []
    throw error
  }
}

export function getNotificationState(): NotificationState {
  if (!window.isSecureContext
    || !('Notification' in window)
    || !('serviceWorker' in navigator)
    || !('locks' in navigator)) {
    return 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(enabledKey) === 'true'
    ? 'on'
    : 'off'
}

export async function enableNotifications(): Promise<NotificationState> {
  const permission = await Notification.requestPermission()
  if (permission === 'granted') localStorage.setItem(enabledKey, 'true')
  return getNotificationState()
}

export function disableNotifications(): NotificationState {
  localStorage.removeItem(enabledKey)
  return getNotificationState()
}

export async function deliverReminders(reminders: ExpiryNotification[]): Promise<void> {
  // The lock stops two open tabs from announcing the same reminder.
  await navigator.locks.request('catatouille-reminders', async () => {
    if (getNotificationState() !== 'on') return
    const delivered = readDelivered()
    const undelivered = selectUndelivered(reminders, delivered)
    if (undelivered.length === 0) return

    await navigator.serviceWorker.register('/reminder-worker.js')
    const registration = await navigator.serviceWorker.ready
    const { title, body } = describeReminders(undelivered)
    await registration.showNotification(title, {
      body,
      icon: '/catatouille.svg',
      tag: undelivered.map(reminderKey).join(','),
    })
    localStorage.setItem(deliveredKey, JSON.stringify(recordDelivered(reminders, delivered)))
  })
}
