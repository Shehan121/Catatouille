import { expect, test, type Page } from '@playwright/test'

/** Takes a picture of a label drawn in a separate page. */
async function photographLabel(page: Page, html: string): Promise<Buffer> {
  const labelPage = await page.context().newPage()
  await labelPage.setViewportSize({ width: 900, height: 600 })
  await labelPage.setContent(`<body style="margin:60px;font-family:Arial,sans-serif;background:#fff">${html}</body>`)
  const picture = await labelPage.screenshot()
  await labelPage.close()
  return picture
}

test('a photographed label is read on the device and only saved after review', async ({ page }) => {
  const year = new Date().getFullYear() + 1
  const picture = await photographLabel(page, `
    <h1 style="font-size:84px;margin:0">Greek Yogurt</h1>
    <p style="font-size:26px">Ingredients: milk, live cultures</p>
    <p style="font-size:38px">USE BY 15 MAR ${year}</p>`)

  // Nothing may leave this server: no outside hosts, and no upload of the picture.
  const outside: string[] = []
  const sent: string[] = []
  page.context().on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') outside.push(request.url())
    if (request.method() !== 'GET') sent.push(url.pathname)
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Add an item' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Picture of the label').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: picture })
  await expect(form.getByText('Found on the label.')).toBeVisible({ timeout: 15_000 })
  await expect(form.getByLabel('Item name')).toHaveValue('Greek Yogurt')
  await expect(form.locator('input[type="date"]')).toHaveValue(`${year}-03-15`)
  expect(outside).toEqual([])
  expect(sent).toEqual([])

  await form.getByLabel('Item name').fill('Greek yogurt, large')
  await form.getByLabel('Amount').fill('1 tub')
  await form.getByRole('button', { name: 'Add to pantry' }).click()
  const row = page.getByRole('row').filter({ hasText: 'Greek yogurt, large' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Remove Greek yogurt, large' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove without recording' }).click()
  await expect(row).toHaveCount(0)
})

test('a picture without a label, a broken file and a missing reader leave manual entry open', async ({ page }) => {
  const picture = await photographLabel(page, '')
  await page.goto('/')
  await page.getByRole('button', { name: 'Add an item' }).click()
  const form = page.getByRole('dialog')
  const input = form.getByLabel('Picture of the label')

  await input.setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: picture })
  await expect(form.getByText('Nothing on this label could be read.')).toBeVisible({ timeout: 15_000 })
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(form.getByText('This picture could not be opened.')).toBeVisible()
  await page.context().route('**/*traineddata*.gz?/**', (route) => route.abort())
  await input.setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: picture })
  await expect(form.getByText('The label reader could not be started.')).toBeVisible({ timeout: 15_000 })
  await form.getByLabel('Item name').fill('Typed by hand')
  await expect(form.getByRole('button', { name: 'Add to pantry' })).toBeEnabled()
})
