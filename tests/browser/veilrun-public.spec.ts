import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { platform, arch } from 'node:os';
const runtime = '/games/neon-district/index.html?diagnostics=1&test=1';
const state = (page: any) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function enter(page: any, url = runtime) {
  await page.goto(url);
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}

test('automatic WebGL compatibility renders without multisampling when WebGPU is unavailable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', {
      value: undefined,
      configurable: true,
    });
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    );
  });
  await enter(page);
  const before = await state(page);
  expect(before.backend).toBe('WEBGL2');
  expect(before.antialiasSamples).toBe(0);
  await page.keyboard.down('KeyW');
  try {
    await expect
      .poll(async () => (await state(page)).position.z)
      .toBeLessThan(before.position.z - 1);
  } finally {
    await page.keyboard.up('KeyW');
  }
  expect(errors).toEqual([]);
});

test('players can remap movement, export progress, reject invalid imports and restore a save', async ({
  page,
}) => {
  await enter(page);
  await page.keyboard.press('Escape');
  await page.locator('#player-tools summary').click();
  await page
    .getByRole('button', { name: 'Remap Forward', exact: true })
    .click();
  await page.keyboard.press('ArrowUp');
  await page.locator('#pause-hint').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  const before = await state(page);
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => (await state(page)).position.z)
    .toBeLessThan(before.position.z - 1);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Escape');
  const downloaded = page.waitForEvent('download');
  await page.locator('#export-save').click();
  const file = await downloaded;
  const saved = await readFile((await file.path())!, 'utf8');
  expect(JSON.parse(saved).game.credits).toBe(before.credits);
  await page.locator('#import-save').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{broken'),
  });
  await expect(page.locator('#player-tools-status')).toContainText(
    'not valid JSON'
  );
  expect((await state(page)).credits).toBe(before.credits);
  const imported = JSON.parse(saved);
  imported.game.credits = 2468;
  await page.locator('#import-save').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported)),
  });
  await expect(page.locator('#player-tools-status')).toContainText('2468');
  await page.locator('#confirm-import').click();
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  expect((await state(page)).credits).toBe(2468);
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await page.keyboard.press('Escape');
  await page.locator('#player-tools summary').click();
  await expect(
    page.getByRole('button', { name: 'Remap Forward', exact: true })
  ).toHaveText('Up');
});

for (const backend of ['default', 'webgl'])
  test(`sustained district traversal and pause cycles: ${backend}`, async ({
    page,
    browser,
  }, testInfo) => {
    const seconds = Number(process.env.VEILRUN_SOAK_SECONDS || 180);
    test.setTimeout(seconds * 1000 + 120000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() =>
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: false })
      )
    );
    await enter(page, runtime + (backend === 'webgl' ? '&renderer=webgl' : ''));
    const route = [
      { x: 66, z: 66 },
      { x: -198, z: 198 },
      { x: 66, z: -198 },
      { x: 330, z: -198 },
      { x: -264, z: -264 },
      { x: 198, z: 198 },
    ];
    const samples: any[] = [];
    const start = Date.now();
    let step = 0;
    while (Date.now() - start < seconds * 1000) {
      const position = route[step++ % route.length];
      await page.evaluate(
        (p) => (window as any).veilrunTest.teleport({ ...p, y: 1.8 }),
        position
      );
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(1500);
      await page.keyboard.up('KeyW');
      await page.keyboard.press('Escape');
      const paused = await state(page);
      await page.waitForTimeout(150);
      expect((await state(page)).elapsed).toBe(paused.elapsed);
      await page.locator('#pause-hint').click();
      await expect.poll(async () => (await state(page)).paused).toBe(false);
      await page.waitForTimeout(3000);
      const d = await state(page);
      expect(d.activeCrowd).toBeLessThanOrEqual(d.crowdBudget);
      expect(d.activity.maxAdUploadsPerFrame).toBeLessThanOrEqual(2);
      expect(Number.isFinite(d.position.x)).toBe(true);
      samples.push({
        second: (Date.now() - start) / 1000,
        backend: d.backend,
        antialiasSamples: d.antialiasSamples,
        renderScale: d.renderScale,
        renderSize: d.renderSize,
        frameMs: d.frameMs,
        calls: d.calls,
        triangles: d.triangles,
        gpuBytes: d.gpuBytes,
        geometries: d.geometries,
        resources: d.resourceInventory,
        position: d.position,
      });
    }
    await testInfo.attach(`soak-${platform()}-${backend}`, {
      body: JSON.stringify(
        {
          platform: platform(),
          arch: arch(),
          browser: browser.version(),
          seconds,
          errors,
          samples,
        },
        null,
        2
      ),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
    if (backend === 'webgl') expect(samples.at(-1).backend).toBe('WEBGL2');
    for (const sample of samples) {
      if (sample.backend === 'WEBGL2') expect(sample.antialiasSamples).toBe(0);
      expect(sample.renderScale).toBeGreaterThanOrEqual(0.36);
      expect(sample.renderScale).toBeLessThanOrEqual(0.72);
    }
    const warmed = samples.slice(6);
    if (warmed.length > 4) {
      expect(warmed.at(-1).geometries).toBeLessThanOrEqual(
        Math.max(...warmed.slice(0, 4).map((s) => s.geometries)) + 50
      );
      // Offscreen actors upload their existing geometry on first appearance.
      // Scene identity separately catches real allocations across route cycles.
      expect(new Set(warmed.map((s) => s.resources.geometryHash)).size).toBe(1);
      expect(new Set(warmed.map((s) => s.resources.sceneGeometries)).size).toBe(
        1
      );
    }
  });
