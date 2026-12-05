import { expect, test } from '@playwright/test'

function dateInDays(daysFromToday: number): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + daysFromToday)
  return date.toISOString().slice(0, 10)
}

test('pantry CRUD updates expiry reminders and equipment-based recipes', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Use what expires first' })).toBeVisible()

  await page.getByRole('button', { name: 'Add an item' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Item name').fill('Tomatoes')
  await dialog.getByLabel('Amount').fill('3')
  await dialog.getByLabel('Category').selectOption('Produce')
  await dialog.locator('input[type="date"]').fill(dateInDays(2))
  await dialog.getByRole('button', { name: 'Add to pantry' }).click()

  const pantryRow = page.getByRole('row').filter({ hasText: 'Tomatoes' })
  await expect(pantryRow).toBeVisible()
  const reminders = page.locator('.reminders-panel')
  await expect(reminders.getByText('Tomatoes')).toBeVisible()
  await expect(reminders.getByText('Use in 2 days')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toHaveCount(0)

  const oven = page.getByRole('checkbox', { name: 'Oven' })
  await oven.click()
  await expect(oven).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toBeVisible()
  await oven.click()
  await expect(oven).not.toBeChecked()
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toHaveCount(0)
  await expect(reminders.getByText('Use in 2 days')).toBeVisible()

  await page.getByRole('button', { name: 'Edit Tomatoes' }).click()
  const editDialog = page.getByRole('dialog')
  await editDialog.getByLabel('Item name').fill('Tomatoes ripe')
  await editDialog.getByLabel('Amount').fill('4 medium')
  await editDialog.locator('input[type="date"]').fill(dateInDays(10))
  await editDialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Tomatoes ripe' })).toContainText('4 medium')
  await expect(reminders.getByText('Tomatoes ripe')).toHaveCount(0)

  await oven.click()
  await expect(oven).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toBeVisible()
  page.once('dialog', (confirmation) => confirmation.accept())
  await page.getByRole('button', { name: 'Remove Tomatoes ripe' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Tomatoes ripe' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toHaveCount(0)
})
