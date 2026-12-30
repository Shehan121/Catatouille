import { expect, test } from '@playwright/test'

function dateInDays(daysFromToday: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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
  await page.getByRole('button', { name: 'Remove Tomatoes ripe' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Tomatoes ripe' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Tomato and spinach toast' })).toHaveCount(0)
})

test('pantry search, filters, sorting, and no-results state', async ({ page }) => {
  await page.goto('/')

  async function addItem(name: string, category: string, useBy: string) {
    await page.getByRole('button', { name: 'Add an item' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Item name').fill(name)
    await dialog.getByLabel('Amount').fill('1')
    await dialog.getByLabel('Category').selectOption(category)
    await dialog.locator('input[type="date"]').fill(useBy)
    await dialog.getByRole('button', { name: 'Add to pantry' }).click()
  }

  await addItem('Zucchini', 'Produce', dateInDays(10))
  await addItem('Milk', 'Dairy', dateInDays(2))
  await addItem('Apples', 'Produce', dateInDays(-1))

  await expect(page.getByRole('row').filter({ hasText: 'Milk' }).locator('[data-category-icon="milk"]')).toHaveCount(1)
  await expect(page.getByRole('row').filter({ hasText: 'Apples' }).locator('[data-category-icon="leaf"]')).toHaveCount(1)

  await page.getByRole('searchbox', { name: 'Search pantry items' }).fill('milk')
  await expect(page.getByRole('row').filter({ hasText: 'Milk' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Zucchini' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('combobox', { name: 'Filter by category' }).selectOption('Produce')
  await page.getByRole('combobox', { name: 'Filter by expiry state' }).selectOption('Expired')
  await expect(page.getByRole('row').filter({ hasText: 'Apples' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Milk' })).toHaveCount(0)
  await expect(page.getByRole('row').filter({ hasText: 'Zucchini' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('combobox', { name: 'Sort pantry items' }).selectOption('name')
  const pantryRows = page.getByRole('table', { name: 'Pantry items' }).getByRole('row')
  await expect(pantryRows.nth(1)).toContainText('Apples')

  await page.getByRole('searchbox', { name: 'Search pantry items' }).fill('missing')
  await expect(page.getByText('No pantry items match these filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).last().click()
  await expect(page.getByRole('row').filter({ hasText: 'Zucchini' })).toBeVisible()
})
