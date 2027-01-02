// Reproduce district-transition hitches using real movement and a repeated route.
// NEON_PROFILE=1 npm run build:neon-district retains readable CPU profile names.
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const label = process.argv[2] || 'current';
if (!/^[a-z0-9-]+$/i.test(label)) throw new Error('Use a simple result label.');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3817';
const quality = process.env.VEILRUN_PROFILE_QUALITY || 'BALANCED';
const rate = Number(process.env.VEILRUN_PROFILE_CPU || 1);
const seconds = Number(process.env.VEILRUN_PROFILE_SECONDS || 25);
const backends = process.env.VEILRUN_PROFILE_BACKEND
  ? [process.env.VEILRUN_PROFILE_BACKEND]
  : ['default', 'webgl'];
fs.mkdirSync('.local', { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: 'chromium' });
  const results = [];
  try {
    for (const backend of backends) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript((quality) => {
        localStorage.setItem(
          'neon-district-settings-v1',
          JSON.stringify({ quality, audio: false })
        );
        localStorage.setItem(
          'veilrun-save-v2',
          JSON.stringify({ version: 2, worldSeed: 42 })
        );
      }, quality);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      await page.goto(
        base +
          '/games/neon-district/index.html?diagnostics=1&test=1' +
          (backend === 'webgl' ? '&renderer=webgl' : '')
      );
      await page.locator('#enter-button').click({ timeout: 90000 });
      await page.waitForFunction(
        () => !window.neonDistrictDiagnostics().paused
      );
      await page.evaluate(() =>
        document.getElementById('dismiss-onboarding')?.click()
      );
      for (const pass of ['first', 'repeat']) {
        await page.evaluate(() =>
          window.veilrunTest.teleport({ x: -264, y: 1.8, z: 90, yaw: 0 })
        );
        await page.waitForTimeout(700);
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
        await cdp.send('Profiler.start');
        await page.keyboard.down('KeyW');
        const capture = await page.evaluate(
          (seconds) =>
            new Promise((resolve) => {
              const frames = [],
                longTasks = [],
                districts = [];
              const observer = new PerformanceObserver((list) =>
                longTasks.push(
                  ...list
                    .getEntries()
                    .map((e) => ({ start: e.startTime, ms: e.duration }))
                )
              );
              observer.observe({ type: 'longtask' });
              let previous,
                start,
                district = '';
              function tick(t) {
                start ??= t;
                const name =
                  document.getElementById('district-name')?.textContent;
                if (name !== district) {
                  districts.push({ at: t - start, name });
                  district = name;
                }
                if (previous !== undefined) frames.push(t - previous);
                previous = t;
                if (t - start < seconds * 1000) requestAnimationFrame(tick);
                else {
                  observer.disconnect();
                  resolve({ frames, longTasks, districts });
                }
              }
              requestAnimationFrame(tick);
            }),
          seconds
        );
        await page.keyboard.up('KeyW');
        const { profile } = await cdp.send('Profiler.stop');
        const diagnostics = await page.evaluate(() =>
          window.neonDistrictDiagnostics()
        );
        fs.writeFileSync(
          `.local/travel-${label}-${backend}-${pass}.cpuprofile`,
          JSON.stringify(profile)
        );
        const samples = [...capture.frames].sort((a, b) => a - b);
        const timing = {
          p50: samples[Math.floor(samples.length * 0.5)],
          p95: samples[Math.floor(samples.length * 0.95)],
          p99: samples[Math.floor(samples.length * 0.99)],
          max: samples.at(-1),
          over33: samples.filter((t) => t > 33.4).length,
          over50: samples.filter((t) => t > 50).length,
        };
        const result = {
          backend: diagnostics.backend,
          quality,
          rate,
          pass,
          timing,
          ...capture,
          diagnostics,
          errors,
        };
        results.push(result);
        console.log(
          JSON.stringify({
            backend: result.backend,
            pass,
            timing,
            position: diagnostics.position,
            districts: capture.districts,
            longTasks: capture.longTasks.length,
            errors,
          })
        );
      }
      await page.close();
    }
  } finally {
    await browser.close();
    fs.writeFileSync(
      `.local/travel-${label}.json`,
      JSON.stringify(results, null, 2)
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
