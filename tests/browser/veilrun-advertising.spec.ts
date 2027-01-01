import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';

let server: Server, probeURL: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-advertising-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  const files = new Map<string, { body: Buffer | string; type: string }>();
  files.set('/probe.js', {
    body: bundle.outputFiles[0].text,
    type: 'text/javascript',
  });
  files.set('/font.woff2', {
    body: await readFile('public/fonts/Manrope-Latin.woff2'),
    type: 'font/woff2',
  });
  for (const name of ['fashion', 'drink', 'food', 'audio'])
    files.set(`/art/${name}.webp`, {
      body: await readFile(`neon-district-app/assets/advertising/${name}.webp`),
      type: 'image/webp',
    });
  server = createServer((req, res) => {
    const file = files.get((req.url || '/').split('?')[0]);
    res.setHeader('Content-Type', file?.type || 'text/html');
    res.end(
      file?.body ||
        '<!doctype html><title>Advertising render check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

for (const backend of ['default', 'webgl']) {
  test(`photographic campaigns render and reuse textures across every format (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`${probeURL}/?${backend}`);
    await page.waitForFunction(() => !!(window as any).advertisingProbe);
    const result = await page.evaluate(() =>
      (window as any).advertisingProbe.compare()
    );
    expect(result.changedPixels).toBeGreaterThan(65000);
    expect(result.bluePixels).toBeGreaterThan(15000);
    expect(result.orangePixels).toBeGreaterThan(15000);
    expect(result.after.images).toHaveLength(4);
    expect(result.after.imageErrors).toBe(0);
    expect(result.after.textures).toBe(32);
    expect(result.after).toEqual(result.before);
    expect(result.after.uploads.every((v: number) => v === 1)).toBe(true);
    const glow = await page.evaluate(() =>
      (window as any).advertisingProbe.compareGlow()
    );
    expect(glow.glowPixels).toBeGreaterThan(3000);
    expect(glow.tintPixels).toBeGreaterThan(3000);
    expect(glow.centerChangedPixels).toBe(0);
    expect(glow.occludedGlowPixels).toBe(0);
    expect(glow.glowRayHits).toBe(0);
    expect(glow.textures).toBe(1);
    expect(glow.textureVersion).toBe(1);
    if (backend === 'webgl') expect(result.backend).toBe('WebGL');
    await page
      .locator('canvas')
      .screenshot({ path: info.outputPath('campaign-render.png') });
    await info.attach('gpu-campaign-check', {
      body: JSON.stringify(result),
      contentType: 'application/json',
    });
    await info.attach('gpu-glow-check', {
      body: JSON.stringify(glow),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });

  test(`city campaigns rotate without texture growth and stop while hidden or paused (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript(() =>
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: false })
      )
    );
    await page.goto(
      `/games/neon-district/index.html?diagnostics=1&test=1${backend === 'webgl' ? '&renderer=webgl' : ''}`
    );
    await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
    await page.locator('#enter-button').click();
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.evaluate(() => {
      document.getElementById('dismiss-onboarding')?.click();
      (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: -60 });
      (window as any).veilrunTest.lookAt({ x: 104, y: 38, z: -125 });
    });
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    const total = (d: any) =>
      d.advertising.screens.reduce(
        (n: number, s: any) => n + s.switches,
        d.advertising.tower.switches
      );
    await page.waitForTimeout(750);
    const before = await state();
    expect(before.advertising.images).toHaveLength(4);
    expect(before.advertising.imageErrors).toBe(0);
    expect(before.architecture.mediaPanels).toBe(48);
    expect(before.advertising.screens).toHaveLength(22);
    expect(
      new Set(before.advertising.screens.map((s: any) => s.format)).size
    ).toBeGreaterThanOrEqual(3);
    // Real game time, with no test-only clock advancement. One complete longest
    // campaign interval must elapse before asserting texture/resource stability.
    await expect
      .poll(async () => (await state()).elapsed - before.elapsed, {
        timeout: 90000,
        intervals: [1000],
      })
      .toBeGreaterThan(29);
    const after = await state();
    expect(total(after)).toBeGreaterThan(total(before));
    expect(after.advertising.textures).toBe(before.advertising.textures);
    expect(after.advertising.materials).toBe(before.advertising.materials);
    expect(after.advertising.signs).toBe(before.advertising.signs);
    expect(after.advertising.uploads).toEqual(before.advertising.uploads);
    expect(after.advertising.glow).toEqual(before.advertising.glow);
    expect(after.advertising.glow.instances).toBe(96);
    expect(after.activity.maxAdUploadsPerFrame).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('advertising-street.png') });
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 66, y: -100, z: -60 })
    );
    await page.waitForTimeout(750);
    const hidden = await state();
    await page.waitForTimeout(1600);
    expect(total(await state())).toBe(total(hidden));
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state()).paused).toBe(true);
    const paused = await state();
    await page.waitForTimeout(800);
    expect(total(await state())).toBe(total(paused));
    await info.attach('campaign-budget', {
      body: JSON.stringify({
        backend: after.backend,
        elapsed: after.elapsed - before.elapsed,
        before: before.advertising,
        after: after.advertising,
        mediaPanels: after.architecture.mediaPanels,
      }),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
