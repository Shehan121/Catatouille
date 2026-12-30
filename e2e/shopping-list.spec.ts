import { expect, test } from '@playwright/test'

test('missing recipe ingredients become a combined shopping list', async ({ page }) => {
  const created = await page.request.post('/api/pantry', {
    data: { name: 'Baby spinach', amount: '1 bag', category: 'Produce', useBy: null },
  })
  const { item } = await created.json() as { item: { id: string } }
  await page.request.put('/api/equipment', { data: { equipment: ['Stovetop', 'Blender'] } })

  try {
    await page.goto('/')
    const list = page.getByRole('region', { name: 'Shopping list' })
    await expect(list.getByText('Your list is empty.')).toBeVisible()

    // A failed change explains itself, and trying again repeats that change.
    await page.route('**/api/shopping-list/recipes', (route) => route.abort(), { times: 1 })
    await page.getByRole('button', { name: 'Add missing ingredients for Green goddess bowl' }).click()
    await expect(page.getByRole('alert')).toContainText('Your shopping list was not updated.')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('2 ingredients added to your shopping list')).toBeVisible()
    await page.getByRole('button', { name: 'Add missing ingredients for Creamy spinach soup' }).click()
    await expect(page.getByText('2 ingredients added to your shopping list, 1 combined')).toBeVisible()

    await expect(list.getByRole('listitem')).toHaveCount(3)
    await expect(list.getByText('Spinach', { exact: true })).toHaveCount(0)
    await expect(list.getByText('350 g')).toBeVisible()

    const yogurt = list.getByRole('checkbox', { name: 'Purchased Greek yogurt' })
    await yogurt.click()
    await expect(yogurt).toBeChecked()
    await expect(list.getByText('2 left to buy')).toBeVisible()

    await page.reload()
    await expect(yogurt).toBeChecked()
    await list.getByRole('button', { name: 'Remove Avocado from shopping list' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(2)
  } finally {
    const listed = await (await page.request.get('/api/shopping-list')).json() as { items: Array<{ id: string }> }
    for (const { id } of listed.items) await page.request.delete(`/api/shopping-list/${id}`)
    await page.request.delete(`/api/pantry/${item.id}`)
    await page.request.put('/api/equipment', { data: { equipment: [] } })
  }
})
