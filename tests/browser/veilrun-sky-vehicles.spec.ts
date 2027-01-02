import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

let server: Server, url: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-sky-vehicle-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  server = createServer((req, res) => {
    const js = req.url?.startsWith('/probe.js');
    res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html');
    res.end(
      js
        ? bundle.outputFiles[0].text
        : '<!doctype html><title>VEILRUN sky vehicle check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

for (const backend of ['default', 'webgl']) {
  test(`sky vehicle silhouettes, underside and shared LOD resources render (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(`${url}/?${backend}`);
    await page.waitForFunction(() => !!(window as any).skyVehicleProbe);
    const inventory = await page.evaluate(() =>
      (window as any).skyVehicleProbe.inspect()
    );
    expect(inventory.geometries).toEqual(inventory.after);
    expect(new Set(inventory.near.map((v: any) => v.design)).size).toBe(4);
    for (let i = 0; i < 4; i++) {
      expect(inventory.near[i].triangles).toBeLessThan(4000);
      expect(inventory.far[i].triangles).toBeLessThan(
        inventory.near[i].triangles * 0.5
      );
      expect(inventory.near[i].draws).toBeLessThanOrEqual(i === 3 ? 8 : 6);
      expect(
        inventory.bounds[i].every((n: number) => Number.isFinite(n) && n > 0)
      ).toBe(true);
    }
    for (const under of [false, true]) {
      const pixels = await page.evaluate(
        (under) => (window as any).skyVehicleProbe.pixels(under),
        under
      );
      expect(pixels.every((count: number) => count > 2000)).toBe(true);
      await page.screenshot({
        path: info.outputPath(under ? 'underside.png' : 'sky-vehicles.png'),
      });
    }
    if (backend === 'webgl') expect(inventory.backend).toBe('WebGL');
    await info.attach('models', {
      body: JSON.stringify(inventory),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });

  test(`city sky traffic faces its direction and keeps shared geometry while crossing LODs (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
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
    // Orientation is assigned by the first traffic update, not pointer capture.
    await expect
      .poll(async () => (await state()).activity.traffic, { timeout: 15000 })
      .toBeGreaterThan(0);
    const before = await state();
    expect(before.skyVehicles.traffic).toHaveLength(9);
    expect(before.skyVehicles.police).toHaveLength(4);
    expect(before.highways.traffic).toBe(64);
    expect(before.airPatrols.every((p: any) => p.beamEmitterError < 1e-8)).toBe(
      true
    );
    expect(
      new Set(before.skyVehicles.traffic.map((c: any) => c.design)).size
    ).toBe(3);
    for (const car of before.skyVehicles.traffic) {
      const tx = car.axis === 'x' ? Math.sign(car.speed) : 0,
        tz = car.axis === 'z' ? Math.sign(car.speed) : 0;
      expect(Math.cos(car.yaw) * tx - Math.sin(car.yaw) * tz).toBeCloseTo(1, 5);
    }
    for (const pos of [
      { x: 66, y: 1.8, z: 85 },
      { x: -264, y: 1.8, z: -238 },
      { x: 264, y: 1.8, z: 238 },
    ]) {
      await page.evaluate((p) => (window as any).veilrunTest.teleport(p), pos);
      await page.waitForTimeout(500);
      const d = await state();
      expect(d.resourceInventory.geometryHash).toBe(
        before.resourceInventory.geometryHash
      );
      expect(d.skyVehicles.kits).toEqual(before.skyVehicles.kits);
      expect(d.skyVehicles.traffic.some((c: any) => c.lod === 'far')).toBe(
        true
      );
      expect(
        d.highways.cars.every(
          (c: any) => c.model.triangles < 4000 && c.model.draws <= 5
        )
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    const paused = (await state()).skyVehicles;
    await page.waitForTimeout(350);
    const still = (await state()).skyVehicles;
    expect(still.traffic.map((c: any) => c.rotorUpdates)).toEqual(
      paused.traffic.map((c: any) => c.rotorUpdates)
    );
    expect(still.police.map((c: any) => c.rotorUpdates)).toEqual(
      paused.police.map((c: any) => c.rotorUpdates)
    );
    await info.attach('fleet', {
      body: JSON.stringify((await state()).skyVehicles),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
