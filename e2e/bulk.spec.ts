import { expect, test } from '@playwright/test'

const ids = new Map<string, string>()

test.beforeEach(async ({ page, request }) => {
  const { items } = await (await request.get('/api/pantry')).json() as { items: Array<{ id: string }> }
  for (const { id } of items) await request.delete(`/api/pantry/${id}`)
  for (const name of ['Bulk beans', 'Bulk corn', 'Bulk peas', 'Kept salt']) {
    const created = await request.post('/api/pantry', {
      data: { name, amount: '1', category: 'Other', useBy: null },
    })
    ids.set(name, (await created.json() as { item: { id: string } }).item.id)
  }
  await page.goto('/')
})

test.afterEach(async ({ request }) => {
  for (const id of ids.values()) await request.delete(`/api/pantry/${id}`)
})

test('several items are selected by keyboard, confirmed, and removed together', async ({ page }) => {
  const bar = page.getByRole('group', { name: 'Selected items' })
  await page.getByRole('checkbox', { name: 'Select Bulk beans' }).press('Space')
  await page.getByRole('checkbox', { name: 'Select Bulk corn' }).press('Space')
  await expect(bar.getByRole('status')).toHaveText('2 selected')

  // Cancel has focus, so a stray Enter closes the question and removes nothing.
  const removeSelected = bar.getByRole('button', { name: 'Remove selected' })
  await removeSelected.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Remove 2 items' })
  await expect(dialog.getByRole('listitem')).toHaveText([/Bulk beans/, /Bulk corn/])
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(removeSelected).toBeFocused()

  await removeSelected.click()
  await dialog.getByRole('button', { name: 'Threw them all away' }).click()
  await expect(page.getByText('2 items recorded as thrown away')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Pantry', exact: true })).toBeFocused()
  await expect(page.getByRole('row').filter({ hasText: 'Bulk' })).toHaveCount(1)
  await expect(page.getByRole('row').filter({ hasText: 'Kept salt' })).toHaveCount(1)
})

test('a filtered-out item is never part of a bulk change', async ({ page, request }) => {
  await page.getByRole('checkbox', { name: 'Select all items' }).click()
  await page.getByRole('searchbox', { name: 'Search pantry items' }).fill('bulk')
  const bar = page.getByRole('group', { name: 'Selected items' })
  await expect(bar.getByRole('status')).toHaveText('3 selected')

  await bar.getByRole('button', { name: 'Change selected' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change 3 items' })
  const save = dialog.getByRole('button', { name: 'Change 3 items' })
  await expect(save).toBeDisabled()
  await dialog.getByRole('combobox', { name: 'Category' }).selectOption('Pantry')
  await dialog.getByRole('combobox', { name: 'Use-by date' }).selectOption('set')
  await dialog.getByLabel('New use-by date').fill('2031-05-06')
  await save.click()
  await expect(page.getByText('3 items updated')).toBeVisible()

  const { items } = await (await request.get('/api/pantry')).json() as {
    items: Array<{ name: string; category: string; useBy: string | null }>
  }
  for (const item of items) {
    const isKept = item.name === 'Kept salt'
    expect([item.name, item.category, item.useBy])
      .toEqual([item.name, isKept ? 'Other' : 'Pantry', isKept ? null : '2031-05-06'])
  }
})

test('a partly failed change names what failed, and a lost connection can be retried', async ({ page, request }) => {
  await page.getByRole('checkbox', { name: 'Select Bulk beans' }).click()
  await page.getByRole('checkbox', { name: 'Select Bulk corn' }).click()
  await page.getByRole('button', { name: 'Remove selected' }).click()
  const dialog = page.getByRole('dialog', { name: 'Remove 2 items' })

  await page.route('**/api/pantry/bulk', (route) => route.abort(), { times: 1 })
  await dialog.getByRole('button', { name: 'Used them all' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Can’t reach the pantry server')

  // Someone else removes one of them in the meantime.
  await request.delete(`/api/pantry/${ids.get('Bulk corn')}`)
  await dialog.getByRole('button', { name: 'Used them all' }).click()
  await expect(dialog.getByRole('alert')).toContainText('1 item recorded as used. 1 could not be changed')
  await expect(dialog.getByRole('listitem')).toHaveText(['Bulk corn: no longer in your pantry'])
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Bulk' })).toHaveCount(1)
})
