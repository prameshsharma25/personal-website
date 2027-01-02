import { defineConfig, devices } from '@playwright/test';
// Hosted Windows machines may have only a software graphics adapter. Measure
// the available drivers at the same resolution before choosing one for CI.
// This changes the browser driver only; gameplay timing and assertions stay real.
const ciAngle =
  process.env.CI && process.platform === 'win32'
    ? process.env.VEILRUN_CI_ANGLE
    : undefined;
const graphicsArgs =
  ciAngle === 'swiftshader'
    ? [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ]
    : ciAngle === 'd3d11-warp'
      ? ['--use-gl=angle', '--use-angle=d3d11-warp']
      : [];
export default defineConfig({
  testDir: 'tests/browser',
  testMatch: 'veilrun-*.spec.ts',
  // Distribute individual scenarios evenly between CI shards. Each machine
  // still renders only one browser at a time to avoid software-GPU contention.
  fullyParallel: true,
  timeout: 180000,
  // UI state waits are functional checks, not GPU-speed benchmarks. Full-city
  // software rendering can take several seconds to acknowledge native input.
  expect: { timeout: 15000 },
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
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      args: graphicsArgs,
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : {}),
    },
  },
  webServer: {
    command: 'node scripts/serve-veilrun.mjs',
    port: 3838,
    reuseExistingServer: !process.env.CI,
  },
});
