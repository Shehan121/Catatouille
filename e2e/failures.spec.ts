import { expect, test } from '@playwright/test'

test('a failed first load is not shown as an empty pantry and can be retried', async ({ page }) => {
  await page.route('**/api/pantry', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Can’t reach the pantry server')
  await expect(page.getByText('Your pantry could not be loaded')).toBeVisible()
  await expect(page.getByText('Your pantry is empty')).toHaveCount(0)

  await page.unroute('**/api/pantry')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Your pantry could not be loaded')).toHaveCount(0)
})

test('a failed save keeps the form, names the cause, and sends a fast double click once', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add an item' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Item name').fill('Barley')
  await dialog.getByLabel('Amount').fill('1 bag')
  const save = dialog.getByRole('button', { name: 'Add to pantry' })

  async function failWith(status: number, body: object) {
    await page.unroute('**/api/pantry')
    await page.route('**/api/pantry', (route) => route.request().method() === 'POST'
      ? route.fulfill({ status, json: body })
      : route.continue())
  }

  await failWith(500, { error: 'Internal server error' })
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('The pantry server ran into a problem')

  await failWith(400, { error: 'Invalid pantry item', issues: [{ field: 'name', message: 'Too long' }] })
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('name: Too long')
  await expect(dialog.getByLabel('Item name')).toHaveValue('Barley')

  let posts = 0
  await page.unroute('**/api/pantry')
  await page.route('**/api/pantry', async (route) => {
    if (route.request().method() === 'POST') {
      posts += 1
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    await route.continue()
  })
  await save.evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('row').filter({ hasText: 'Barley' })).toHaveCount(1)
  expect(posts).toBe(1)
})

test('a removal that succeeded is shown even when the reload after it fails', async ({ page, request }) => {
  await request.post('/api/pantry', { data: { name: 'Quinoa', amount: '1', category: 'Pantry', useBy: null } })
  await page.goto('/')

  await page.route('**/outcome', (route) => route.abort())
  await page.getByRole('button', { name: 'Remove Quinoa' }).click()
  await page.getByRole('button', { name: 'Used it' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Can’t reach the pantry server')

  await page.unroute('**/outcome')
  await page.route('**/api/recipes', (route) => route.abort())
  await page.getByRole('button', { name: 'Used it' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('row').filter({ hasText: 'Quinoa' })).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('Your change was saved')

  await page.unroute('**/api/recipes')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('retrying a failed equipment change sends the change again', async ({ page }) => {
  await page.goto('/')
  const blender = page.getByRole('checkbox', { name: 'Blender' })
  await expect(blender).not.toBeChecked()
  await page.route('**/api/equipment', (route) => route.request().method() === 'PUT'
    ? route.abort()
    : route.continue())
  await blender.click()
  await expect(page.getByRole('alert')).toContainText('Your equipment was not saved')
  await expect(blender).not.toBeChecked()

  await page.unroute('**/api/equipment')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(blender).toBeChecked()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await blender.click()
  await expect(blender).not.toBeChecked()
})
