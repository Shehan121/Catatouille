import { expect, test } from '@playwright/test'

test('pantry dialog keeps focus inside and closes with Escape', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Use what expires first' })).toBeVisible()

  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()

  const addButton = page.getByRole('button', { name: 'Add an item' })
  await addButton.focus()
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Item name')).toBeFocused()
  await expect(dialog).toHaveAttribute('aria-describedby', 'item-form-hint')

  await page.keyboard.press('Shift+Tab')
  const focusStaysInsideDialog = await page.evaluate(
    () => document.activeElement?.closest('[role="dialog"]') !== null,
  )
  expect(focusStaysInsideDialog).toBe(true)

  for (let press = 0; press < 6; press += 1) {
    await page.keyboard.press('Tab')
    const stillInside = await page.evaluate(
      () => document.activeElement?.closest('[role="dialog"]') !== null,
    )
    expect(stillInside).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(addButton).toBeFocused()
})

test('pantry table and equipment controls expose accessible names', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: 'Add an item' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Item name').fill('Rice grains a11y')
  await dialog.getByLabel('Amount').fill('1 kg')
  await dialog.getByLabel('Category').selectOption('Other')
  await dialog.getByRole('button', { name: 'Add to pantry' }).click()

  const table = page.getByRole('table', { name: 'Pantry items' })
  await expect(table).toBeVisible()
  await expect(table).toHaveAttribute('aria-colcount', '5')
  await expect(table.getByRole('columnheader', { name: 'Ingredient' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Rice grains a11y' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Oven' })).toHaveAccessibleName('Oven')

  await page.getByRole('button', { name: 'Remove Rice grains a11y' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).click()
  await expect(table).toHaveCount(0)
})
