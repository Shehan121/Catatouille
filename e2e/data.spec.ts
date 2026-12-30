import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('exports the pantry, reports duplicates and invalid files, then imports', async ({ page, request }) => {
  const { items: existing } = await (await request.get('/api/pantry')).json()
  for (const item of existing) await request.delete(`/api/pantry/${item.id}`)
  await request.post('/api/pantry', {
    data: { name: 'Lentils', amount: '500 g', category: 'Pantry', useBy: null },
  })

  await page.goto('/')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export pantry' }).click()
  const exported = JSON.parse(await readFile(await (await downloading).path(), 'utf8'))
  expect(exported.items).toEqual([
    { name: 'Lentils', amount: '500 g', category: 'Pantry', useBy: null },
  ])

  const section = page.getByRole('region', { name: 'Your data' })
  async function choose(data: unknown) {
    await section.getByLabel('Pantry export file').setInputFiles({
      name: 'pantry.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
  }
  const oats = { name: 'Oats', amount: '1 bag', category: 'Pantry', useBy: null }

  await choose({ ...exported, items: [{ ...oats, useBy: '2030-02-30' }] })
  await section.getByRole('button', { name: 'Import file' }).click()
  await expect(section.getByRole('alert')).toContainText('Item 1, useBy')
  await expect(page.getByRole('row').filter({ hasText: 'Oats' })).toHaveCount(0)

  await choose({ ...exported, items: [...exported.items, oats] })
  await section.getByRole('button', { name: 'Import file' }).click()
  await expect(section.getByRole('alert')).toContainText('Lentils: already in your pantry')
  await expect(page.getByRole('row').filter({ hasText: 'Oats' })).toHaveCount(0)

  await section.getByRole('button', { name: 'Skip duplicates and import' }).click()
  await expect(page.getByText('Imported 1 item, skipped 1 item')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Oats' })).toHaveCount(1)
  await expect(page.getByRole('row').filter({ hasText: 'Lentils' })).toHaveCount(1)
})
