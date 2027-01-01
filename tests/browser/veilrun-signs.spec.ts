import { test, expect } from '@playwright/test';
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
  server = createServer((req, res) => {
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
    expect(result.frontLetterPixels).toBeGreaterThan(1000);
    expect(result.rearBrightPixels).toBe(0);
    expect(result.rearOpaquePixels).toBe(880 * 144);
    if (backend === 'webgl') expect(result.backend).toBe('WebGL');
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
    expect(errors).toEqual([]);
  });
}
