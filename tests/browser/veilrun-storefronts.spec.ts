import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
let server: Server, probeURL: string;
test.setTimeout(120000);
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-storefront-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  const font = await readFile('public/fonts/Manrope-Latin.woff2');
  server = createServer((req, res) => {
    const js = req.url?.startsWith('/probe.js'),
      f = req.url === '/font.woff2';
    res.setHeader(
      'Content-Type',
      f ? 'font/woff2' : js ? 'text/javascript' : 'text/html'
    );
    res.end(
      f
        ? font
        : js
          ? bundle.outputFiles[0].text
          : '<!doctype html><title>Street frontage review</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(
  async () => new Promise<void>((done) => server.close(() => done()))
);
for (const backend of ['default', 'webgl']) {
  test(`physical storefronts render without billboard panels or mirrored lettering / ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1200, height: 760 });
    await page.goto(probeURL + '/?' + backend);
    await page.waitForFunction(() => !!(window as any).storefrontProbe);
    for (const district of [
      'lower',
      'kabuki',
      'federal',
      'signal',
      'glass',
      'neon',
      'central',
      'residential',
    ]) {
      const d = await page.evaluate(
        (d) => (window as any).storefrontProbe.draw(d),
        district
      );
      expect(d.billboardPanels).toBe(0);
      expect(d.calls).toBeLessThanOrEqual(6);
      expect(d.drawBatches).toBe(3);
      expect(d.lights).toBe(0);
      const canopy = d.colliders.find((b: any) => b.walkableTop);
      expect(canopy.minY).toBeGreaterThan(3.4);
      expect(canopy.maxY - canopy.minY).toBeCloseTo(0.23);
      await page.screenshot({ path: info.outputPath(district + '.png') });
    }
    const ink = await page.evaluate(() =>
      (window as any).storefrontProbe.rearInk()
    );
    expect(ink.front).toBeGreaterThan(150);
    expect(ink.rear).toBe(0);
    expect(errors).toEqual([]);
  });
  test(`city entrances remain clear and shared frontage textures stay fixed / ${backend}`, async ({
    page,
  }, info) => {
    // Four full-city readbacks are substantially slower on software GPUs.
    test.setTimeout(240000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() =>
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: false })
      )
    );
    await page.goto(
      '/games/neon-district/index.html?diagnostics=1&test=1' +
        (backend === 'webgl' ? '&renderer=webgl' : '')
    );
    await page.locator('#enter-button').click({ timeout: 90000 });
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    await expect.poll(async () => (await state()).paused).toBe(false);
    await page.evaluate(() =>
      document.getElementById('dismiss-onboarding')?.click()
    );
    const initial = await state();
    expect(initial.storefronts.frontages).toBeGreaterThan(30);
    expect(initial.storefronts.materials).toBe(3);
    expect(initial.storefronts.textures).toBe(1);
    expect(initial.storefronts.textureBytes).toBeLessThanOrEqual(
      16 * 1024 * 1024
    );
    expect(initial.storefronts.billboardPanels).toBe(0);
    const fixtures = await page.evaluate(() =>
      (window as any).veilrunTest.fixtures()
    );
    for (const p of fixtures.storefronts.filter(
      (p: any) => p.enterable && !p.markOnly
    )) {
      const entry = fixtures.doors.find(
        (e: any) => Math.abs(e.x - p.x) < 0.01 && Math.abs(e.frontZ - p.z) < 10
      );
      expect(entry, 'No door for ' + p.title).toBeTruthy();
      const clear = await page.evaluate((e: any) => {
        const t = (window as any).veilrunTest;
        return [0, 1, 2, 3, 4].every(
          (n) => !t.collisionAt(e.frontX, e.frontZ + n, 0)
        );
      }, entry);
      expect(clear, p.title).toBe(true);
    }
    // A real fall and walk verify the new canopy does not become another
    // decorative surface that traps the player after a grapple release.
    const canopy = fixtures.collisionBoxes.find(
      (b: any) =>
        b.storefrontId && b.walkableTop && b.label.includes('AFTERGLOW')
    );
    expect(canopy).toBeTruthy();
    await page.evaluate((b: any) => {
      (window as any).veilrunTest.teleport({
        x: (b.minX + b.maxX) / 2,
        y: b.maxY + 6,
        z: (b.minZ + b.maxZ) / 2,
      });
    }, canopy);
    await expect
      .poll(async () => (await state()).position.y)
      .toBeCloseTo(canopy.maxY + 1.8, 1);
    const landed = await state();
    expect(landed.motion.penetrating).toBe(false);
    expect(landed.motion.onGround).toBe(true);
    await page.evaluate((p: any) => {
      (window as any).veilrunTest.lookAt({ x: p.x + 3, y: p.y, z: p.z });
    }, landed.position);
    await page.keyboard.down('KeyW');
    try {
      await expect
        .poll(async () => (await state()).position.x - landed.position.x, {
          timeout: 4000,
          intervals: [50],
        })
        .toBeGreaterThan(0.8);
    } finally {
      await page.keyboard.up('KeyW');
    }
    expect((await state()).motion.penetrating).toBe(false);
    for (const name of [
      'AFTERGLOW',
      'CIVIC RESERVE',
      'NEON MART',
      'STACK 09',
    ]) {
      const p = fixtures.storefronts.find((p: any) => p.title === name);
      expect(p).toBeTruthy();
      await page.evaluate((p: any) => {
        const t = (window as any).veilrunTest;
        t.teleport({ x: p.x + 8, y: 1.8, z: p.z - 14 });
        t.lookAt({ x: p.x, y: 3.5, z: p.z });
      }, p);
      await page.waitForTimeout(150);
      const d = await state();
      expect(d.storefronts.textureVersion).toBe(
        initial.storefronts.textureVersion
      );
      expect(d.storefronts.visibleBatches).toBeGreaterThan(0);
      await page.screenshot({
        path: info.outputPath(
          name.toLowerCase().replaceAll(' ', '-') + '-street.png'
        ),
      });
    }
    await info.attach('frontage-budget', {
      body: JSON.stringify((await state()).storefronts, null, 2),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
