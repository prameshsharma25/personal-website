import { test, expect } from '@playwright/test';
import { writeFile, readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

let server: Server, probeURL: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-signs-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  server = createServer(async (req, res) => {
    if (req.url?.startsWith('/assets/')) {
      const file = resolve('neon-district-app', req.url.slice(1));
      const assetPath = relative(resolve('neon-district-app/assets'), file);
      if (assetPath.startsWith('..') || isAbsolute(assetPath)) {
        res.writeHead(403);
        res.end();
        return;
      }
      try {
        res.end(await readFile(file));
      } catch {
        res.writeHead(404);
        res.end();
      }
      return;
    }
    const js = req.url?.startsWith('/probe.js');
    res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html');
    res.end(
      js
        ? bundle.outputFiles[0].text
        : '<!doctype html><title>Sign back check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

for (const backend of ['default', 'webgl']) {
  test(`underground sign shows text only on its front (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${probeURL}/?${backend}`);
    await page.waitForFunction(() => !!(window as any).signsProbe);
    const result = await page.evaluate(() =>
      (window as any).signsProbe.compare()
    );
    await page
      .locator('canvas')
      .screenshot({ path: info.outputPath('sign-front.png') });
    await page.evaluate(() => (window as any).signsProbe.draw(true));
    await page
      .locator('canvas')
      .screenshot({ path: info.outputPath('sign-back.png') });
    await info.attach('sign-pixels', {
      body: JSON.stringify(result),
      contentType: 'application/json',
    });
    const clearance = await page.evaluate(() =>
      (window as any).signsProbe.clearance()
    );
    await info.attach('sign-clearance', {
      body: JSON.stringify(clearance, null, 2),
      contentType: 'application/json',
    });
    await writeFile(
      info.outputPath('clearance.json'),
      JSON.stringify(clearance, null, 2)
    );
    console.log(
      JSON.stringify({
        backend,
        count: clearance.count,
        atlasBytes: clearance.atlasBytes,
        blocked: clearance.results
          .filter((s: any) => s.blocked.length)
          .map((s: any) => ({
            title: s.title,
            position: s.position,
            blocked: s.blocked.length,
            first: s.blocked[0],
          })),
      })
    );
    await page.evaluate(() => (window as any).signsProbe.entrance());
    await page
      .locator('canvas')
      .screenshot({ path: info.outputPath('low-signal-entrance.png') });
    const other = await page.evaluate(() =>
      (window as any).signsProbe.otherSigns()
    );
    await writeFile(
      info.outputPath('other-clearance.json'),
      JSON.stringify(other, null, 2)
    );
    console.log(
      JSON.stringify(
        other.map((a: any) => ({
          space: a.space,
          count: a.count,
          bytes: a.atlasBytes,
          blocked: a.results
            .filter((s: any) => s.blocked.length)
            .map((s: any) => s.title),
        }))
      )
    );
    console.log(JSON.stringify(result));
    expect(result.frontLetterPixels).toBeGreaterThan(1000);
    expect(result.rearBrightPixels).toBe(0);
    expect(result.rearOpaquePixels).toBe(880 * 144);
    if (backend === 'webgl') expect(result.backend).toBe('WebGL');
    expect(
      clearance.results
        .filter((s: any) => s.blocked.length)
        .map((s: any) => s.title)
    ).toEqual([]);
    expect(
      other.flatMap((a: any) =>
        a.results
          .filter((s: any) => s.blocked.length)
          .map((s: any) => `${a.space}: ${s.title}`)
      )
    ).toEqual([]);
    for (const space of other)
      if (space.atlasBytes)
        expect(space.atlasBytes).toBeLessThanOrEqual(8 * 1024 * 1024);
    expect(errors).toEqual([]);
  });
}
