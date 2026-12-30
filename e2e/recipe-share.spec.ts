import { expect, test, type Page } from '@playwright/test'

const recipeText = [
  'Green goddess bowl',
  'A quick bowl with a creamy yogurt dressing',
  '',
  expect.stringMatching(/^Serves 2, 20 min, about \d+ kcal per serving$/),
  '',
  'Already have:',
  '- Avocado (1)',
  '',
  'Still need:',
  '- Spinach (150 g)',
  '- Greek yogurt (200 g)',
  '',
  'Optional:',
  '- Lemon juice',
  '- Toasted seeds',
]

let itemId = ''

test.beforeEach(async ({ request }) => {
  const created = await request.post('/api/pantry', {
    // Everything here except the matched ingredient itself is private.
    data: { name: 'Grandma’s avocado', amount: '7 hidden', category: 'Produce', useBy: '2031-02-03' },
  })
  itemId = (await created.json() as { item: { id: string } }).item.id
})

test.afterEach(async ({ request }) => {
  await request.delete(`/api/pantry/${itemId}`)
})

/** Replaces what the browser offers for sharing. Payloads are kept on window.shared. */
async function stubSharing(page: Page, share: 'works' | 'cancelled' | 'missing', clipboard: 'works' | 'missing') {
  await page.addInitScript(([shareMode, clipboardMode]) => {
    const shared: unknown[] = []
    Object.assign(window, { shared })
    Object.defineProperty(navigator, 'share', {
      value: shareMode === 'missing' ? undefined : async (data: unknown) => {
        if (shareMode === 'cancelled') throw new DOMException('Cancelled', 'AbortError')
        shared.push(data)
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: clipboardMode === 'missing' ? undefined : { writeText: async (text: string) => shared.push({ text }) },
    })
  }, [share, clipboard])
}

async function readShared(page: Page) {
  const shared = await page.evaluate(() => (window as unknown as { shared: Array<{ text: string }> }).shared)
  return shared.map(({ text, ...rest }) => ({ ...rest, lines: text.split('\n') }))
}

test('sharing sends the recipe without a link or private pantry details', async ({ page }) => {
  await stubSharing(page, 'works', 'works')
  await page.goto('/')
  await page.getByRole('button', { name: 'Share Green goddess bowl' }).click()
  await expect.poll(() => readShared(page)).toEqual([{ title: 'Green goddess bowl', lines: recipeText }])
})

test('closing the share sheet does nothing else', async ({ page }) => {
  await stubSharing(page, 'cancelled', 'works')
  await page.goto('/')
  await page.getByRole('button', { name: 'Share Green goddess bowl' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.toast')).toHaveCount(0)
  expect(await readShared(page)).toEqual([])
})

test('without a share sheet the recipe is copied, and without a clipboard it is shown', async ({ page, context }) => {
  await stubSharing(page, 'missing', 'works')
  await page.goto('/')
  await page.getByRole('button', { name: 'Share Green goddess bowl' }).click()
  await expect(page.getByText('Green goddess bowl copied')).toBeVisible()
  expect(await readShared(page)).toEqual([{ lines: recipeText }])

  const plainHttp = await context.newPage()
  await stubSharing(plainHttp, 'missing', 'missing')
  await plainHttp.goto('/')
  const share = plainHttp.getByRole('button', { name: 'Share Green goddess bowl' })
  await share.click()
  const text = plainHttp.getByRole('dialog', { name: 'Share Green goddess bowl' }).getByRole('textbox')
  await expect(text).toBeFocused()
  expect((await text.inputValue()).split('\n')).toEqual(recipeText)
  await plainHttp.keyboard.press('Escape')
  await expect(share).toBeFocused()
})

test('printing shows only the recipe, then restores the page', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {}
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Print Green goddess bowl' }).click()
  await page.emulateMedia({ media: 'print' })
  const sheet = page.locator('.print-sheet')
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Green goddess bowl')
  await expect(sheet.getByRole('listitem')).toHaveText([
    'Avocado (1)', 'Spinach (150 g)', 'Greek yogurt (200 g)', 'Lemon juice', 'Toasted seeds',
  ])
  await expect(sheet).not.toContainText('Grandma')
  await expect(page.getByRole('main')).toBeHidden()

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('main')).toBeVisible()
})
