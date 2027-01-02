import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
let server: Server, probeURL: string;
test.setTimeout(150000);
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-district-kit-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  server = createServer(async (req, res) => {
    try {
      if (
        req.url?.startsWith('/assets/models/') &&
        /^\/assets\/models\/[a-z0-9-]+\.glb$/.test(req.url)
      ) {
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.end(await readFile(resolve('neon-district-app', req.url.slice(1))));
        return;
      }
      const js = req.url?.startsWith('/probe.js');
      res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html');
      res.end(
        js
          ? bundle.outputFiles[0].text
          : '<!doctype html><title>District asset review</title><script type="module" src="/probe.js"></script>'
      );
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});
test('Blender exports render all six renovated families and the botanical gallery', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(probeURL);
  await page.waitForFunction(() => !!(window as any).districtKitProbe);
  for (const kind of [
    'lower',
    'neon',
    'glass',
    'central',
    'signal',
    'residential',
    'trees',
  ]) {
    const r = await page.evaluate(
      (kind) => (window as any).districtKitProbe.draw(kind, 0),
      kind
    );
    expect(r.triangles).toBeGreaterThan(1000);
    expect(r.calls).toBeLessThanOrEqual(12);
    await page.screenshot({ path: info.outputPath(kind + '.png') });
  }
  const middle = await page.evaluate(() =>
    (window as any).districtKitProbe.draw('lower', 1)
  );
  expect(middle.triangles).toBeGreaterThan(5000);
  await page.screenshot({ path: info.outputPath('lower-middle.png') });
  expect(errors).toEqual([]);
});
for (const backend of ['default', 'webgl'])
  test(`district trees retain shared geometry across city visits / ${backend}`, async ({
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
      '/games/neon-district/index.html?diagnostics=1&test=1' +
        (backend === 'webgl' ? '&renderer=webgl' : '')
    );
    await page.locator('#enter-button').click({ timeout: 90000 });
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    await expect.poll(async () => (await state()).paused).toBe(false);
    const first = await state();
    expect(first.architecture.buildingModels).toBe(72);
    expect(first.architecture.treeModels).toBe(27);
    expect(first.vegetation.materials).toBe(1);
    for (const district of [
      'lower',
      'neon',
      'kabuki',
      'federal',
      'glass',
      'central',
      'signal',
      'residential',
    ])
      expect(first.vegetation.byDistrict[district], district).toBeGreaterThan(
        0
      );
    expect(first.vegetation.bySpecies.bonsai).toBe(8);
    expect(first.vegetation.bySpecies['cloud-pine']).toBe(15);
    const treeGeometry = first.vegetation.geometryIds;
    expect(first.vegetation.geometries).toBe(27);
    const trees = await page.evaluate(
      () => (window as any).veilrunTest.fixtures().trees
    );
    const visits = [];
    for (const district of [
      'lower',
      'neon',
      'glass',
      'residential',
      'kabuki',
    ]) {
      const t = trees.find(
        (t: any) =>
          t.district === district &&
          t.species !== 'bonsai' &&
          (district !== 'lower' || t.z > 250)
      );
      await page.evaluate((t: any) => {
        (window as any).veilrunTest.teleport({
          x: t.x + 7,
          y: t.y + 1.8,
          z: t.z + 9,
        });
        (window as any).veilrunTest.lookAt({ x: t.x, y: t.y + 3, z: t.z });
      }, t);
      await expect
        .poll(async () => (await state()).vegetation.visibleByLOD[0])
        .toBeGreaterThan(0);
      const d = await state();
      expect(d.vegetation.geometryIds).toEqual(treeGeometry);
      expect(d.vegetation.materials).toBe(1);
      visits.push({
        district,
        vegetation: d.vegetation,
        calls: d.calls,
        triangles: d.triangles,
      });
      if (district === 'lower' || district === 'kabuki')
        await page.screenshot({
          path: info.outputPath(district + '-street.png'),
        });
    }
    await info.attach('district-streaming', {
      body: JSON.stringify(visits, null, 2),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
