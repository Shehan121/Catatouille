import { expect, test } from '@playwright/test'

test('removing an item records what happened to it', async ({ page, request }) => {
  for (const name of ['Yogurt', 'Lettuce']) {
    await request.post('/api/pantry', { data: { name, amount: '1', category: 'Other', useBy: null } })
  }
  // Other specs share this API and may have recorded outcomes already.
  await page.route('**/api/history', (route) => route.fulfill({ json: { history: [] } }))
  await page.goto('/')
  const history = page.getByRole('region', { name: 'Food history' })
  await expect(history.getByText('Nothing recorded yet')).toBeVisible()
  await page.unroute('**/api/history')
  await page.reload()

  const removeYogurt = page.getByRole('button', { name: 'Remove Yogurt' })
  await removeYogurt.click()
  await expect(page.getByRole('dialog', { name: 'Remove Yogurt' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(removeYogurt).toBeFocused()

  await removeYogurt.click()
  await page.getByRole('button', { name: 'Used it' }).click()
  await expect(removeYogurt).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove Lettuce' }).click()
  await page.getByRole('button', { name: 'Threw it away' }).click()

  const entries = history.getByRole('listitem')
  await expect(entries.nth(0)).toContainText('Lettuce')
  await expect(entries.nth(0)).toContainText('Thrown away')
  await expect(entries.nth(1)).toContainText('Yogurt')
  await expect(entries.nth(1)).toContainText('Used')

  await page.reload()
  await expect(entries.nth(0)).toContainText('Lettuce')
  await expect(entries.nth(1)).toContainText('Yogurt')
})
