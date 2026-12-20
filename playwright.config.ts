import { defineConfig } from '@playwright/test'

const local = 'http://127.0.0.1:4190/'
export default defineConfig({
  testDir: 'e2e',
  workers: 2,
  use: {
    baseURL: process.env.DEMO_URL || local,
    channel: process.env.CHROME_CHANNEL || undefined,
    locale: 'ru-RU',
    viewport: { width: 1440, height: 960 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.DEMO_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4190 --strictPort',
        url: local,
      },
})
