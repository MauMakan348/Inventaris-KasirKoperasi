import { defineConfig, devices } from '@playwright/test'

const backendPort = Number(process.env.E2E_BACKEND_PORT || 8100)
const frontendPort = Number(process.env.E2E_FRONTEND_PORT || 5183)

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]] : 'list',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${frontendPort}`,
    browserName: 'chromium',
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', testMatch: /mobile\.spec\.js/, use: { ...devices['iPhone 12'] } },
  ],
  webServer: [
    {
      command: `cd ../backend && php artisan serve --host=127.0.0.1 --port=${backendPort} --no-reload`,
      url: `http://localhost:${backendPort}/up`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `cd .. && VITE_API_BASE_URL=http://localhost:${backendPort}/api npm run build --prefix frontend -- --outDir dist-e2e && npm run preview --prefix frontend -- --host 127.0.0.1 --outDir dist-e2e --port ${frontendPort} --strictPort`,
      url: `http://localhost:${frontendPort}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
