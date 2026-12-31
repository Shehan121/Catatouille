import { expect, test, type Page } from '@playwright/test'

/** The sizes named in the README. Keep the two in step. */
const viewports = [
  { name: 'small phone', width: 320, height: 568 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'phone on its side', width: 844, height: 390 },
  { name: 'tablet', width: 768, height: 1024 },
]
const minimumTarget = 44

function dateInDays(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function expectNoSidewaysScroll(page: Page) {
  const overflowing = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth <= width) return []
    return Array.from(document.querySelectorAll('body *'))
      .filter((element) => element.getBoundingClientRect().right > width + 1)
      .map((element) => `${element.tagName}.${element.className}`)
  })
  expect(overflowing).toEqual([])
}

/** Checkboxes count with their label, because tapping the label works too. */
async function findSmallTargets(page: Page, scope: string) {
  return await page.locator(scope).evaluate((root, minimum) => {
    const controls = Array.from(root.querySelectorAll<HTMLElement>('button, select, input, a.secondary-button'))
    return controls
      .filter((control) => control.checkVisibility())
      .map((control) => ({ control, box: (control.closest('label') ?? control).getBoundingClientRect() }))
      .filter(({ box }) => box.height < minimum - 0.5 || box.width < minimum - 0.5)
      .map(({ control, box }) => `${control.getAttribute('aria-label') ?? control.textContent} ${box.width}x${box.height}`)
  }, minimumTarget)
}

test.beforeEach(async ({ request }) => {
  // A failed test must not leave its items to the next screen size.
  const { items } = await (await request.get('/api/pantry')).json() as { items: Array<{ id: string }> }
  for (const { id } of items) await request.delete(`/api/pantry/${id}`)
})

test.use({ hasTouch: true, isMobile: true })

for (const { name, width, height } of viewports) {
  test(`the pantry can be used by touch on a ${name} (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const longName = 'Slow-roasted tomatoes with garlic and an Extraordinarilylongunbrokenbrandname'

    for (const [item, days] of [[longName, 1], ['Oat milk', 20]] as const) {
      await page.getByRole('button', { name: 'Add an item' }).tap()
      const form = page.getByRole('dialog')
      await form.getByLabel('Item name').fill(item)
      await form.getByLabel('Amount').fill('2 jars of 400 g each')
      await form.locator('input[type="date"]').fill(dateInDays(days))
      expect(await findSmallTargets(page, '[role="dialog"]')).toEqual([])
      await form.getByRole('button', { name: 'Add to pantry' }).tap()
      await expect(form).toHaveCount(0)
    }

    const longRow = page.getByRole('row').filter({ hasText: longName })
    const milkRow = page.getByRole('row').filter({ hasText: 'Oat milk' })
    await expect(longRow).toContainText('Use tomorrow')
    await expectNoSidewaysScroll(page)
    expect(await findSmallTargets(page, 'body')).toEqual([])

    // Search, filter and sort
    await page.getByRole('searchbox', { name: 'Search pantry items' }).fill('oat')
    await expect(longRow).toHaveCount(0)
    await page.getByRole('button', { name: 'Clear filters' }).tap()
    await page.getByRole('combobox', { name: 'Filter by expiry state' }).selectOption('Due soon')
    await expect(milkRow).toHaveCount(0)
    await page.getByRole('button', { name: 'Clear filters' }).tap()
    await page.getByRole('combobox', { name: 'Sort pantry items' }).selectOption('name')
    await expect(page.getByRole('table', { name: 'Pantry items' }).getByRole('row').nth(1)).toContainText('Oat milk')

    // Edit
    await milkRow.getByRole('button', { name: 'Edit Oat milk' }).tap()
    await page.getByRole('dialog').getByLabel('Amount').fill('1 carton')
    await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).tap()
    await expect(milkRow).toContainText('1 carton')

    // Remove one, then the rest with a selection
    await milkRow.getByRole('button', { name: 'Remove Oat milk' }).tap()
    expect(await findSmallTargets(page, 'dialog')).toEqual([])
    await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).tap()
    await expect(milkRow).toHaveCount(0)
    await page.getByRole('checkbox', { name: 'Select all shown items' }).tap()
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'Remove selected' }).tap()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).tap()
    await expect(page.getByRole('row')).toHaveCount(0)
  })
}

test('messages and focused controls stay clear of the bottom navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('checkbox', { name: 'Oven' }).tap()
  const navigation = (await page.locator('.sidebar').boundingBox())!
  const message = (await page.locator('.toast').boundingBox())!
  expect(message.y + message.height).toBeLessThanOrEqual(navigation.y)
  await page.getByRole('checkbox', { name: 'Oven' }).tap()
  await expect(page.getByRole('checkbox', { name: 'Oven' })).not.toBeChecked()

  await page.evaluate(() => window.scrollTo(0, 0))
  const exportButton = page.getByRole('button', { name: 'Export pantry' })
  await exportButton.focus()
  await expect(async () => {
    const box = (await exportButton.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(navigation.y)
  }).toPass()
})
