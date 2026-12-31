import { expect, test, type Page } from '@playwright/test'

// Runs against the production build, see playwright.config.ts.

test.beforeEach(async ({ request }) => {
  const { items } = await (await request.get('/api/pantry')).json() as { items: Array<{ id: string }> }
  for (const { id } of items) await request.delete(`/api/pantry/${id}`)
  await request.post('/api/pantry', { data: { name: 'Ripe avocado', amount: '1', category: 'Produce', useBy: null } })
})

async function openWithOfflineFiles(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('row').filter({ hasText: 'Ripe avocado' })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
    }
  })
}

const banner = (page: Page) => page.getByText('No connection to your pantry server.')

test('the app is installable', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.json')
  const manifest = await (await request.get('/manifest.json')).json() as {
    display: string
    start_url: string
    icons: Array<{ src: string; sizes: string; type: string }>
  }
  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/' })
  for (const { src, sizes, type } of manifest.icons) {
    const response = await request.get(src)
    expect(response.headers()['content-type']).toBe(type)
    // The width is stored at a fixed place in every PNG file.
    expect((await response.body()).readUInt32BE(16)).toBe(Number(sizes.split('x')[0]))
  }
  const session = await page.context().newCDPSession(page)
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors')
  // The test browser is always a private window, which cannot install anything.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([])
})

test('the pantry and opened recipes can be read offline, and nothing is reported as saved', async ({ page, context }) => {
  await openWithOfflineFiles(page)
  await page.getByRole('link', { name: 'View recipe for Green goddess bowl' }).click()
  await expect(page.getByRole('dialog').getByText('Wash the spinach')).toBeVisible()
  await page.keyboard.press('Escape')

  await context.setOffline(true)
  await expect(banner(page)).toBeVisible()
  await page.reload()
  await expect(banner(page)).toBeVisible()
  await expect(page.getByText(/This is your pantry as of/)).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Ripe avocado' })).toBeVisible()
  await page.getByRole('link', { name: 'View recipe for Green goddess bowl' }).click()
  await expect(page.getByRole('dialog').getByText('Wash the spinach')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('No connection.')).toBeVisible()
  await page.keyboard.press('Escape')

  // A new item stays in the form, a changed setting jumps back, and both say why.
  await page.getByRole('button', { name: 'Add an item' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Item name').fill('Offline oats')
  await form.getByLabel('Amount').fill('1')
  await form.getByRole('button', { name: 'Add to pantry' }).click()
  await expect(form.getByRole('alert')).toContainText('nothing was sent')
  await expect(form.getByLabel('Item name')).toHaveValue('Offline oats')
  await form.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Offline oats' })).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Blender' }).click()
  await expect(page.getByRole('alert')).toContainText('Your equipment was not saved.')
  await expect(page.getByRole('checkbox', { name: 'Blender' })).not.toBeChecked()
  await expect(page.locator('.toast')).toHaveCount(0)

  await context.setOffline(false)
  await expect(banner(page)).toHaveCount(0)
  await expect(page.getByText('Connected again.')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Offline oats' })).toHaveCount(0)
})

test('an unreachable server counts as offline too, and signing out removes the copy', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('row').filter({ hasText: 'Ripe avocado' })).toBeVisible()
  // What a proxy answers when the API is down.
  await page.route('**/api/**', (route) => route.fulfill({ status: 502, body: 'Bad gateway' }))
  await page.reload()
  await expect(banner(page)).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Ripe avocado' })).toBeVisible()

  await page.unroute('**/api/**')
  await page.getByRole('button', { name: 'Reconnect' }).click()
  await expect(banner(page)).toHaveCount(0)

  // Only pretends to sign out, because the other specs share this session.
  await page.route('**/api/session', (route) => route.request().method() === 'DELETE'
    ? route.fulfill({ status: 204 })
    : route.fulfill({ json: { account: null, isSignUpOpen: true, isFirstAccount: false } }))
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText('You are signed out.')).toBeVisible()
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
})
