import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5174'

export default defineConfig({
  testDir: './e2e',
  // Every spec shares one in-memory pantry API, so specs must not run in parallel.
  workers: 1,
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      testIgnore: /offline\.spec\.ts/,
      dependencies: ['setup'],
      // Written by e2e/account.setup.ts, so every spec starts signed in.
      use: { storageState: 'test-results/.auth/cook.json' },
    },
    {
      // Offline files only exist in a production build.
      name: 'production build',
      testMatch: /offline\.spec\.ts/,
      dependencies: ['setup'],
      use: { storageState: 'test-results/.auth/cook.json', baseURL: 'http://127.0.0.1:5175' },
    },
  ],
  webServer: [
    {
      command: 'npm run test:e2e:api',
      url: 'http://127.0.0.1:3301/api/health',
      env: {
        ...process.env,
        API_HOST: '127.0.0.1',
        API_PORT: '3301',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock',
      url: baseURL,
      env: {
        ...process.env,
        API_PROXY_TARGET: 'http://127.0.0.1:3301',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5175 --strictPort',
      url: 'http://127.0.0.1:5175',
      env: {
        ...process.env,
        API_PROXY_TARGET: 'http://127.0.0.1:3301',
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
