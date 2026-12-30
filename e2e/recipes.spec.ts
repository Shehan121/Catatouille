import { expect, test } from '@playwright/test'

test('recipe ideas show amounts, servings, missing ingredients and approximate calories', async ({ page }) => {
  const created = await page.request.post('/api/pantry', {
    data: { name: 'Ripe avocado', amount: '1', category: 'Produce', useBy: null },
  })
  const { item } = await created.json() as { item: { id: string } }

  try {
    await page.goto('/')
    const bowl = page.getByRole('article').filter({ hasText: 'Green goddess bowl' })
    await expect(bowl.getByText('In pantry: Ripe avocado (needs 1)')).toBeVisible()
    await expect(bowl.getByText('Also needs: Spinach (150 g) · Greek yogurt (200 g)')).toBeVisible()
    await expect(bowl.getByText('Serves 2')).toBeVisible()
    await expect(bowl.getByText(/^About \d+ kcal \/ serving\*$/)).toBeVisible()
    await expect(page.getByText(/Approximate, calculated from typical values/)).toBeVisible()
  } finally {
    await page.request.delete(`/api/pantry/${item.id}`)
  }
})
