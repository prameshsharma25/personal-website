import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

let probeServer: Server, probeURL: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-character-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  probeServer = createServer((req, res) => {
    res.setHeader(
      'Content-Type',
      req.url?.startsWith('/probe.js') ? 'text/javascript' : 'text/html'
    );
    res.end(
      req.url?.startsWith('/probe.js')
        ? bundle.outputFiles[0].text
        : '<!doctype html><title>VEILRUN character render check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) =>
    probeServer.listen(0, '127.0.0.1', resolve)
  );
  probeURL = `http://127.0.0.1:${(probeServer.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => probeServer.close(() => resolve()));
});

for (const backend of ['default', 'webgl']) {
  test(`character models remain joined while walking, sitting and translating (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`${probeURL}/?${backend}`);
    await page.waitForFunction(() => !!(window as any).characterProbe);
    for (const [stride, seated] of [
      [0, false],
      [0.5, false],
      [0, true],
    ] as const) {
      const result = await page.evaluate(
        ([stride, seated]) =>
          (window as any).characterProbe.compare(stride, seated),
        [stride, seated]
      );
      // Actual GPU pixels, not just object visibility: catches missing pipelines,
      // wrong attribute divisors and articulation applied after world placement.
      expect(result.difference).toBeLessThan(0.002);
      expect(result.foreground).toBeGreaterThan(8000);
      expect(result.batch.drawBatches).toBeLessThanOrEqual(21);
      expect(result.geometry).toHaveLength(21);
      expect(
        result.geometry.every((g: any) => g.triangles > 0 && g.triangles < 4000)
      ).toBe(true);
      if (backend === 'webgl') expect(result.backend).toBe('WebGL');
      await info.attach(`pose-${stride}-${seated}`, {
        body: JSON.stringify(result),
        contentType: 'application/json',
      });
    }
    await page.screenshot({ path: info.outputPath('seated-wardrobe.png') });
    await page.evaluate(() => (window as any).characterProbe.pose());
    await page.screenshot({ path: info.outputPath('wardrobe.png') });
    expect(errors).toEqual([]);
  });

  test(`city and metro character budgets and identities stay stable (${backend})`, async ({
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
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    const initial = await state();
    const original = new Map(
      initial.characters.active.map((c: any) => [c.id, c])
    );
    expect(initial.characters.street.count).toBeGreaterThan(0);
    expect(initial.characters.street.count).toBeLessThanOrEqual(100);
    expect(
      new Set(initial.characters.active.map((c: any) => c.portrait)).size
    ).toBeGreaterThan(8);
    // The spawn is outside the low-profile officer visibility radius.
    await page.evaluate(() =>
      (window as any).veilrunTest.teleport({ x: 130, y: 1.8, z: -56 })
    );
    await expect
      .poll(async () =>
        (await state()).characters.named.some((c: any) => c.outfit === 'police')
      )
      .toBe(true);
    await page.evaluate(() =>
      (window as any).veilrunTest.teleport({ x: -264, y: 1.8, z: -226 })
    );
    await page.waitForTimeout(800);
    const kabuki = await state();
    expect(
      kabuki.characters.active.some((c: any) =>
        ['kimono', 'haori'].includes(c.outfit)
      )
    ).toBe(true);
    expect(kabuki.characters.street.drawBatches).toBeLessThanOrEqual(21);
    await page.evaluate(
      (p) => (window as any).veilrunTest.teleport(p),
      initial.position
    );
    await page.waitForTimeout(500);
    const returned = await state();
    let matched = 0;
    for (const c of returned.characters.active)
      if (original.has(c.id)) {
        expect(c).toEqual(original.get(c.id));
        matched++;
      }
    expect(matched).toBeGreaterThan(20);
    await page.evaluate(() => (window as any).veilrunTest.enterMetro(3));
    await page.waitForTimeout(500);
    const low = await state();
    expect(low.metro.characters.platform.count).toBeLessThanOrEqual(34);
    expect(low.metro.characters.train.count).toBe(48);
    await page.keyboard.press('Escape');
    await page.locator('#quality-select').selectOption('QUALITY');
    await page.locator('#pause-hint').click();
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.waitForTimeout(500);
    const high = await state();
    expect(high.metro.characters.platform.count).toBeLessThanOrEqual(64);
    expect(high.metro.characters.train.count).toBe(72);
    expect(high.metro.characters.cabin.count).toBe(24);
    expect(high.resourceInventory.geometryHash).toBe(
      initial.resourceInventory.geometryHash
    );
    expect(high.crowd).toBe(initial.crowd);
    await info.attach('character-budgets', {
      body: JSON.stringify({
        initial: initial.characters.street,
        kabuki: kabuki.characters.street,
        low: low.metro.characters,
        high: high.metro.characters,
      }),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
