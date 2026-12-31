import { expect, test, type Page } from '@playwright/test'

const password = 'a long enough password'

// Starts signed out, unlike the other specs.
test.use({ storageState: { cookies: [], origins: [] } })

async function signUp(page: Page, email: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create a new account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Use what expires first' })).toBeVisible()
}

test('a new account has its own pantry, and signing out closes it', async ({ page, browser }) => {
  await signUp(page, 'first@example.com')
  await page.getByRole('button', { name: 'Not now' }).click()
  const created = await page.request.post('/api/pantry', {
    data: { name: 'Private plums', amount: '1', category: 'Produce', useBy: null },
  })
  expect(created.status()).toBe(201)
  await page.reload()
  await expect(page.getByRole('row').filter({ hasText: 'Private plums' })).toBeVisible()

  const otherContext = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const other = await otherContext.newPage()
  await signUp(other, 'second@example.com')
  await expect(other.getByText('Your pantry is empty.')).toBeVisible()
  await otherContext.close()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText('You are signed out.')).toBeVisible()
  await expect(page.getByText('Private plums')).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
  await page.goBack()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

  await page.getByLabel('Email').fill('first@example.com')
  await page.getByLabel('Password', { exact: true }).fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('The email address or password is not right')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Private plums' })).toBeVisible()
})

test('a session that ended leads back to signing in, and a failed sign out says so', async ({ page }) => {
  await signUp(page, 'third@example.com')
  await page.route('**/api/session', (route) => route.request().method() === 'DELETE' ? route.abort() : route.continue())
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('alert')).toContainText('You are still signed in.')

  await page.context().clearCookies()
  await page.getByRole('checkbox', { name: 'Oven' }).click()
  await expect(page.getByText('Your session has ended.')).toBeVisible()
})
