import { expect, test } from '@playwright/test'

test('a recipe opens from ideas and saved recipes, scales, and keeps cooking progress', async ({ page }) => {
  const created = await page.request.post('/api/pantry', {
    data: { name: 'Ripe avocado', amount: '1', category: 'Produce', useBy: null },
  })
  const { item } = await created.json() as { item: { id: string } }
  // Saved, but not among the ideas because it needs an oven.
  await page.request.put('/api/favorites/tomato-toast')

  try {
    await page.goto('/')
    const opener = page.getByRole('link', { name: 'View recipe for Green goddess bowl' })
    await opener.click()
    const dialog = page.getByRole('dialog', { name: 'Green goddess bowl' })
    const spinach = dialog.locator('.detail-ingredients li').filter({ hasText: 'Spinach' })
    await expect(spinach).toContainText('150 g')
    await dialog.getByRole('button', { name: 'More servings' }).click()
    await expect(spinach).toContainText('225 g')
    await dialog.getByRole('button', { name: 'Add missing to shopping list' }).click()
    await expect(dialog.getByText('2 ingredients added to your shopping list')).toBeVisible()
    await expect(page.locator('.shopping-list').getByText('225 g')).toHaveCount(1)

    await dialog.getByRole('button', { name: 'Start cooking' }).click()
    await expect(dialog.getByRole('heading', { name: 'Cooking for 3' })).toBeFocused()
    await dialog.getByRole('checkbox').first().check()
    await page.reload()
    await expect(dialog.getByRole('checkbox').first()).toBeChecked()
    await expect(dialog.getByRole('checkbox').nth(1)).not.toBeChecked()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    await page.locator('#saved').getByRole('link', { name: /Tomato and spinach toast/ }).click()
    await expect(page.getByRole('dialog', { name: 'Tomato and spinach toast' })).toContainText('Oven (not switched on')
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await opener.click()
    await dialog.getByRole('button', { name: 'Close recipe' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  } finally {
    const listed = await (await page.request.get('/api/shopping-list')).json() as { items: Array<{ id: string }> }
    for (const { id } of listed.items) await page.request.delete(`/api/shopping-list/${id}`)
    await page.request.delete(`/api/pantry/${item.id}`)
    await page.request.delete('/api/favorites/tomato-toast')
  }
})
