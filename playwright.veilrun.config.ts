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
  testMatch: [
    'veilrun-public.spec.ts',
    'veilrun-streaming.spec.ts',
    'veilrun-route.spec.ts',
    'veilrun-activity.spec.ts',
    'veilrun-recovery.spec.ts',
    'veilrun-grapple.spec.ts',
    'veilrun-building-landings.spec.ts',
    'veilrun-district-assets.spec.ts',
    'veilrun-guidance-flight.spec.ts',
    'veilrun-highway.spec.ts',
    'veilrun-melee.spec.ts',
    'veilrun-skyline.spec.ts',
    'veilrun-vehicle.spec.ts',
    'veilrun-street-cars.spec.ts',
    'veilrun-metro.spec.ts',
    'veilrun-characters.spec.ts',
    'veilrun-citywire.spec.ts',
    'veilrun-signs.spec.ts',
    'veilrun-storefronts.spec.ts',
    'veilrun-soundscape.spec.ts',
    'veilrun-advertising.spec.ts',
    'veilrun-sky-vehicles.spec.ts',
    'veilrun-nightlife.spec.ts',
    'veilrun-george.spec.ts',
    'veilrun-directory.spec.ts',
    'veilrun-flatline.spec.ts',
    'veilrun-police.spec.ts',
    'veilrun-batons.spec.ts',
    'veilrun-underworld.spec.ts',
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
