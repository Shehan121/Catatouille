import { expect, test, type APIRequestContext } from '@playwright/test'

async function emptyKitchen(request: APIRequestContext) {
  const { items } = await (await request.get('/api/pantry')).json() as { items: Array<{ id: string }> }
  for (const { id } of items) await request.delete(`/api/pantry/${id}`)
  await request.put('/api/equipment', { data: { equipment: [] } })
}

test.beforeEach(async ({ page, request }) => {
  await emptyKitchen(request)
  // Other specs share this API and may have recorded food history, which a new kitchen has none of.
  await page.route('**/api/history', (route) => route.fulfill({ json: { history: [] } }))
})

test.afterEach(async ({ request }) => {
  await emptyKitchen(request)
})

test('setup saves equipment and starter items together, and is not offered again', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start setup' }).click()
  const equipment = page.getByRole('region', { name: 'What can you cook with?' })
  await expect(equipment.getByRole('heading')).toBeFocused()
  await equipment.getByRole('checkbox', { name: 'Stovetop' }).click()

  // A change made in the regular panel meanwhile is kept.
  const kitchen = page.locator('#kitchen')
  await kitchen.getByRole('checkbox', { name: 'Oven' }).click()
  await expect(kitchen.getByRole('checkbox', { name: 'Oven' })).toBeChecked()
  await equipment.getByRole('button', { name: 'Next' }).click()

  const items = page.getByRole('region', { name: 'What do you already have?' })
  await items.getByRole('checkbox', { name: 'Pasta' }).click()
  await items.getByRole('checkbox', { name: 'Tomatoes' }).click()
  await items.getByLabel('Amount of Tomatoes').fill('9 small')
  await items.getByLabel('Use-by date for Tomatoes').fill('2031-05-06')

  await page.route('**/api/import*', (route) => route.abort(), { times: 1 })
  const finish = items.getByRole('button', { name: 'Finish and add 2 items' })
  await finish.click()
  await expect(items.getByRole('alert')).toContainText('Your setup was not saved')
  await expect(items.getByLabel('Amount of Tomatoes')).toHaveValue('9 small')
  await finish.click()

  await expect(page.getByText('Your kitchen is set up, with 2 items added')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Tomatoes' })).toContainText('9 small')
  await expect(page.getByRole('row').filter({ hasText: 'Pasta' })).toHaveCount(1)
  await expect(kitchen.getByRole('checkbox', { name: 'Stovetop' })).toBeChecked()
  await expect(kitchen.getByRole('checkbox', { name: 'Oven' })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Tomato and garlic pasta' })).toBeVisible()

  await emptyKitchen(page.request)
  await page.reload()
  await expect(page.getByText('Your pantry is empty.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start setup' })).toHaveCount(0)
})

test('a dismissed setup stays away, and empty sections offer what to do next', async ({ page }) => {
  await page.goto('/')
  // The page works while setup is offered.
  await page.getByRole('button', { name: 'Add your first item' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('button', { name: 'Start setup' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Pantry', exact: true })).toBeFocused()
  await page.reload()
  await expect(page.getByText('Your pantry is empty.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start setup' })).toHaveCount(0)

  const recipes = page.locator('#recipes')
  await expect(recipes.getByRole('link', { name: 'Choose your equipment' })).toHaveAttribute('href', '#kitchen')
  await recipes.getByRole('button', { name: 'Add a pantry item' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Use guided setup' }).click()
  await expect(page.getByRole('region', { name: 'What can you cook with?' })).toBeVisible()
})

test('a kitchen that is already in use is not offered setup', async ({ page, request }) => {
  await request.post('/api/pantry', { data: { name: 'Flour', amount: '1 kg', category: 'Pantry', useBy: null } })
  await page.goto('/')
  await expect(page.getByRole('row').filter({ hasText: 'Flour' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Start setup' })).toHaveCount(0)
})
