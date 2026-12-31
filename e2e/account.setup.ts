import { expect, test as setup } from '@playwright/test'

/** The account that every spec shares. It gets the first household of the in-memory API. */
setup('create the shared account', async ({ request }, testInfo) => {
  const response = await request.post('/api/accounts', {
    data: { email: 'cook@example.com', password: 'correct horse battery' },
  })
  expect(response.status()).toBe(201)
  await request.storageState({ path: `${testInfo.project.outputDir}/.auth/cook.json` })
})
