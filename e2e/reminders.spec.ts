import { expect, test, type Page } from '@playwright/test'

const createdIds: string[] = []

function dateInDays(daysFromToday: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

async function createItem(page: Page, name: string, daysFromToday: number | null): Promise<void> {
  const useBy = daysFromToday === null ? null : dateInDays(daysFromToday)
  const response = await page.request.post('/api/pantry', {
    data: { name, amount: '1', category: 'Other', useBy },
  })
  expect(response.status()).toBe(201)
  createdIds.push((await response.json() as { item: { id: string } }).item.id)
}

/** Replaces the system notification UI with a list that survives a page reload. */
async function stubNotifications(page: Page, answer: NotificationPermission): Promise<void> {
  await page.addInitScript((decision) => {
    const permission = () => (sessionStorage.getItem('test.permission') ?? 'default') as NotificationPermission
    Object.defineProperty(Notification, 'permission', { get: permission })
    Notification.requestPermission = async () => {
      sessionStorage.setItem('test.permission', decision)
      return decision
    }
    ServiceWorkerRegistration.prototype.showNotification = async (title, options) => {
      const shown = JSON.parse(sessionStorage.getItem('test.shown') ?? '[]') as string[]
      sessionStorage.setItem('test.shown', JSON.stringify([...shown, `${title} | ${options?.body}`]))
    }
  }, answer)
}

function shownNotifications(page: Page): Promise<string[]> {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('test.shown') ?? '[]') as string[])
}

test.beforeEach(async ({ page }) => {
  // Items left by other specs would be announced too. The API is in memory and only for tests.
  const { items } = await (await page.request.get('/api/pantry')).json() as { items: Array<{ id: string }> }
  for (const { id } of items) await page.request.delete(`/api/pantry/${id}`)
})

test.afterEach(async ({ page }) => {
  for (const id of createdIds.splice(0)) await page.request.delete(`/api/pantry/${id}`)
  await page.request.put('/api/reminder-settings', { data: { leadDays: 3 } })
})

test('lead time and notifications can be changed, without repeating a reminder', async ({ page }) => {
  await stubNotifications(page, 'granted')
  await createItem(page, 'Reminder cream', 6)
  await createItem(page, 'Reminder salt', null)
  await page.goto('/')

  const panel = page.locator('.reminders-panel')
  await expect(panel.getByText('no use-by date, so no reminder')).toBeVisible()
  await expect(panel.getByText('Reminder cream')).toHaveCount(0)

  const toggle = panel.getByRole('checkbox', { name: 'Browser notifications' })
  await toggle.click()
  await expect(toggle).toBeChecked()
  expect(await shownNotifications(page)).toEqual([])

  // A failed save explains itself, and trying again repeats it.
  await page.route('**/api/reminder-settings', (route) => route.abort(), { times: 1 })
  await panel.getByRole('combobox', { name: 'Remind me' }).selectOption('7')
  await expect(page.getByRole('alert')).toContainText('Your reminder setting was not saved.')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(panel.getByText('Reminder cream')).toBeVisible()
  await expect.poll(() => shownNotifications(page)).toEqual(['Reminder cream | Use in 6 days'])

  await page.reload()
  await expect(panel.getByText('Reminder cream')).toBeVisible()
  await expect(toggle).toBeChecked()
  await expect(panel.getByRole('combobox', { name: 'Remind me' })).toHaveValue('7')

  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await createItem(page, 'Reminder butter', 1)
  await page.reload()
  await expect(panel.getByText('Reminder butter')).toBeVisible()
  expect(await shownNotifications(page)).toEqual(['Reminder cream | Use in 6 days'])

  // Turning it back on announces only what was never announced.
  await toggle.click()
  await expect.poll(() => shownNotifications(page)).toEqual([
    'Reminder cream | Use in 6 days',
    'Reminder butter | Use tomorrow',
  ])
})

test('a blocked permission leaves the in-app list working', async ({ page }) => {
  await stubNotifications(page, 'denied')
  await createItem(page, 'Reminder fish', 1)
  await page.goto('/')

  const panel = page.locator('.reminders-panel')
  const toggle = panel.getByRole('checkbox', { name: 'Browser notifications' })
  await toggle.click()
  await expect(panel.getByText('Notifications are blocked in your browser settings')).toBeVisible()
  await expect(toggle).toBeDisabled()
  await expect(panel.getByText('Reminder fish')).toBeVisible()
  expect(await shownNotifications(page)).toEqual([])
})
