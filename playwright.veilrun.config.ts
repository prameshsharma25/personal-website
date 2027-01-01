import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/browser',
  testMatch: [
    'veilrun-public.spec.ts',
    'veilrun-route.spec.ts',
    'veilrun-activity.spec.ts',
    'veilrun-recovery.spec.ts',
    'veilrun-grapple.spec.ts',
  ],
  timeout: 180000,
  workers: 1,
  reporter: [
    ['list'],
    ['json', { outputFile: '.local/veilrun-public-results.json' }],
  ],
  outputDir: '.local/veilrun-public-artifacts',
  use: {
    baseURL: 'http://127.0.0.1:3838',
    ...devices['Desktop Chrome'],
    // Match desktop Chrome's full-browser headless mode. The separate headless
    // shell failed initial pointer capture in the macOS compatibility run.
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  webServer: {
    command: 'node scripts/serve-veilrun.mjs',
    port: 3838,
    reuseExistingServer: !process.env.CI,
  },
});
