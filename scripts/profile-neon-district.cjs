const { chromium } = require('playwright');
const fs = require('node:fs');
const output = process.argv[2] || 'current';
const location = process.env.NEON_PROFILE_LOCATION || 'spawn';
if (!['spawn', 'kabuki'].includes(location))
  throw new Error('NEON_PROFILE_LOCATION must be spawn or kabuki.');
if (!/^[a-z0-9-]+$/i.test(output))
  throw new Error('Use a simple result label.');
fs.mkdirSync('.local', { recursive: true });
const baseURL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3821';
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
  });
  const results = [];
  try {
    for (const rate of [1, 4]) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript((location) => {
        let seed = 42;
        Math.random = () => {
          seed = (1664525 * seed + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        localStorage.setItem(
          'neon-district-settings-v1',
          JSON.stringify({ quality: 'AUTO', audio: false })
        );
        localStorage.setItem(
          'veilrun-save-v2',
          JSON.stringify({
            version: 2,
            worldSeed: 42,
            checkpoint:
              location === 'kabuki' ? { x: -264, z: -250, yaw: 0 } : undefined,
          })
        );
      }, location);
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate });
      await page.goto(
        baseURL +
          (process.env.NEON_RUNTIME_PATH ||
            '/games/neon-district/index.html?diagnostics=1')
      );
      await page
        .locator('#enter-button')
        .waitFor({ state: 'visible', timeout: 90000 });
      await page.locator('#enter-button').click();
      await page.waitForFunction(() => !!document.pointerLockElement);
      // Fixed spawn and seed make GPU/CPU comparisons independent of movement
      // timing. Movement and traversal controls have separate browser checks.
      await page.waitForTimeout(2400);
      await session.send('Profiler.enable');
      await session.send('Profiler.setSamplingInterval', { interval: 1000 });
      await session.send('Profiler.start');
      const frames = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const times = [];
            let last = performance.now();
            const start = last;
            function tick(now) {
              times.push(now - last);
              last = now;
              if (now - start < 10000) requestAnimationFrame(tick);
              else {
                times.sort((a, b) => a - b);
                resolve({
                  count: times.length,
                  p50: times[Math.floor(times.length * 0.5)],
                  p95: times[Math.floor(times.length * 0.95)],
                  mean: times.reduce((a, b) => a + b, 0) / times.length,
                });
              }
            }
            requestAnimationFrame(tick);
          })
      );
      const { profile } = await session.send('Profiler.stop');
      const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
      const totals = {};
      for (let i = 0; i < profile.samples.length; i++) {
        const n = nodes.get(profile.samples[i]);
        const key = n.callFrame.functionName || '(anonymous)';
        totals[key] = (totals[key] || 0) + (profile.timeDeltas[i] || 0);
      }
      const top = Object.entries(totals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 18)
        .map(([name, microseconds]) => ({
          name,
          ms: Math.round(microseconds / 1000),
        }));
      const diagnostics = await page.evaluate(() =>
        window.neonDistrictDiagnostics()
      );
      const result = {
        location,
        browser: browser.version(),
        viewport: { width: 1440, height: 900 },
        seed: 42,
        rate,
        frames,
        diagnostics,
        top,
        errors,
      };
      results.push(result);
      console.log(JSON.stringify(result));
      fs.writeFileSync(
        `.local/neon-${output}-${rate}x.cpuprofile`,
        JSON.stringify(profile)
      );
      await page.close();
    }
  } finally {
    await browser.close();
    fs.writeFileSync(
      `.local/neon-${output}.json`,
      JSON.stringify(results, null, 2)
    );
  }
})();
