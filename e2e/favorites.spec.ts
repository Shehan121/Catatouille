import { expect, test } from '@playwright/test'

test('recipes can be saved, survive a reload, and be unsaved', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Use what expires first' })).toBeVisible()

  for (const [name, amount] of [['Spinach for saving', '1 bag'], ['Yogurt for saving', '1 tub']]) {
    await page.getByRole('button', { name: 'Add an item' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Item name').fill(name)
    await dialog.getByLabel('Amount').fill(amount)
    await dialog.getByRole('button', { name: 'Add to pantry' }).click()
    await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible()
  }

  const recipe = page.getByRole('article').filter({ hasText: 'Green goddess bowl' })
  await expect(recipe).toBeVisible()

  await recipe.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(recipe.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  const savedSection = page.locator('#saved')
  await expect(savedSection.getByText('Green goddess bowl')).toBeVisible()
  await expect(savedSection.getByText('1 saved')).toBeVisible()

  await page.reload()
  await expect(page.locator('#saved').getByText('Green goddess bowl')).toBeVisible()
  await expect(
    page.getByRole('article').filter({ hasText: 'Green goddess bowl' })
      .getByRole('button', { name: 'Saved', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')

  await page.locator('#saved').getByRole('button', {
    name: 'Remove Green goddess bowl from saved recipes',
  }).click()
  await expect(page.locator('#saved').getByText('Green goddess bowl')).toHaveCount(0)
  await expect(page.locator('#saved').getByText('Save a recipe idea and it will stay here.')).toBeVisible()

  for (const name of ['Spinach for saving', 'Yogurt for saving']) {
    await page.getByRole('button', { name: `Remove ${name}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).click()
    await expect(page.getByRole('row').filter({ hasText: name })).toHaveCount(0)
  }
})
