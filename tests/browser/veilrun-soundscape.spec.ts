import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFile } from 'node:fs/promises';

let server: Server, probeURL: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-soundscape-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
  });
  server = createServer((req, res) => {
    const js = req.url?.startsWith('/probe.js');
    res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html');
    res.end(
      js
        ? bundle.outputFiles[0].text
        : '<!doctype html><title>City audio check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(
  async () => new Promise<void>((resolve) => server.close(() => resolve()))
);

test('real audio output pans, remains below clipping, mutes completely and keeps a fixed source budget', async ({
  page,
}, info) => {
  await page.goto(probeURL);
  await page.waitForFunction(() => !!(window as any).soundscapeProbe);
  const state = {
    listener: { x: 0, y: 1.8, z: 0, yaw: 0 },
    vehicles: [{ id: 'car', x: -8, y: 1, z: 0, speed: 35 }],
    volume: 0.65,
  };
  const render = (s: any) =>
    page.evaluate((s) => (window as any).soundscapeProbe(s), s);
  const left = await render(state),
    right = await render({
      ...state,
      listener: { ...state.listener, yaw: Math.PI },
    }),
    silent = await render({ ...state, volume: 0 });
  expect(left.leftRms).toBeGreaterThan(0.001);
  expect(left.leftRms).toBeGreaterThan(left.rightRms * 2);
  expect(right.rightRms).toBeGreaterThan(right.leftRms * 2);
  expect(left.peak).toBeLessThan(0.3);
  expect(silent.peak).toBe(0);
  expect(left.sources).toBe(7);
  expect(left.disposed).toBe(true);
  const preview = await page.evaluate(
    (s) => (window as any).soundscapeProbe(s, true),
    {
      ...state,
      emitters: [
        { id: 'fan', kind: 'vent', x: 6, y: 4, z: 3 },
        { id: 'sign', kind: 'electric', x: 8, y: 3, z: 6 },
        { id: 'kitchen', kind: 'steam', x: -5, y: 2, z: 0 },
      ],
      district: 'kabuki',
    }
  );
  await writeFile(
    info.outputPath('city-environment-review.wav'),
    Buffer.from(preview.wav, 'base64')
  );
  await info.attach('audio-levels', {
    body: JSON.stringify({ left, right, silent }),
    contentType: 'application/json',
  });
});

for (const renderer of ['default', 'webgl'])
  test(`city ambience follows locations, pauses, mutes and persists (${renderer})`, async ({
    page,
  }, info) => {
    page.setDefaultTimeout(15000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem('neon-district-settings-v1'))
        localStorage.setItem(
          'neon-district-settings-v1',
          JSON.stringify({ quality: 'PERFORMANCE', audio: true })
        );
      const speech = {
        speaking: false,
        pending: false,
        current: null as any,
        getVoices: () => [],
        speak(u: any) {
          this.current = u;
          this.speaking = true;
          u.onstart?.();
        },
        cancel() {
          this.current = null;
          this.speaking = false;
        },
      };
      Object.defineProperty(window, 'speechSynthesis', { value: speech });
    });
    const sound = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics().soundscape);
    const pause = async () => {
      await page.keyboard.press('Escape');
      await expect
        .poll(() =>
          page.evaluate(() => (window as any).neonDistrictDiagnostics().paused)
        )
        .toBe(true);
    };
    const resume = async () => {
      await page.locator('#pause-hint').click();
      await page.waitForFunction(
        () =>
          !!document.pointerLockElement &&
          !(window as any).neonDistrictDiagnostics().paused
      );
    };
    await page.goto(
      `/games/neon-district/index.html?diagnostics=1&test=1${renderer === 'webgl' ? '&renderer=webgl' : ''}`
    );
    await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
    expect((await sound()).state).toBe('uninitialized');
    await page.locator('#enter-button').click();
    await expect.poll(async () => (await sound()).state).toBe('running');
    const f = await page.evaluate(() => (window as any).veilrunTest.fixtures());
    const entry = f.doors.find(
      (e: any) => Number.isFinite(e.frontX) && Number.isFinite(e.frontZ)
    );
    await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
      x: entry.frontX,
      y: 1.8,
      z: entry.frontZ,
    });
    await expect
      .poll(async () => (await sound()).layers[0]?.gain ?? 0)
      .toBeGreaterThan(0.05);
    expect((await sound()).sourceCount).toBe(7);
    await page.evaluate(() => {
      (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 85 });
      (window as any).veilrunTest.lookAt({ x: 66, y: 49, z: 25 });
      (window as any).veilrunTest.stageBroadcast();
    });
    // A broadcast can change between protocol calls. Check the ducking flag
    // and its gain together from the same audio update.
    await expect
      .poll(async () => {
        const { ducked, gain } = await sound();
        return { ducked, gain };
      })
      .toEqual({ ducked: true, gain: expect.closeTo(0.65 * 0.34, 2) });
    await page.evaluate(() => (window as any).veilrunTest.enterMetro(3));
    await expect.poll(async () => (await sound()).room).toBe('metro');
    expect((await sound()).passing).toEqual([]);
    expect((await sound()).cutoff).toBe(2200);
    await page.evaluate(() => (window as any).veilrunTest.enterUndercity(0));
    await expect.poll(async () => (await sound()).room).toBe('undercity');
    expect((await sound()).layers[2].id).toBe('service-pipes');
    await pause();
    await expect.poll(async () => (await sound()).state).toBe('suspended');
    const paused = (await sound()).updates;
    await page.waitForTimeout(300);
    expect((await sound()).updates).toBe(paused);
    const setVolume = async (id: string, value: string) =>
      page.locator(id).evaluate((node, value) => {
        (node as HTMLInputElement).value = value;
        node.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
    await setVolume('#ambience-volume', '0');
    await resume();
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await sound()).room).toBe('street');
    await expect.poll(async () => (await sound()).gain).toBe(0);
    // Rain has its own throttled update and Web Audio gain ramp after respawn.
    await expect.poll(async () => (await sound()).rainGain).toBeGreaterThan(0);
    await pause();
    await setVolume('#ambience-volume', '35');
    await page.locator('#audio-toggle').click();
    await setVolume('#audio-volume', '100');
    await resume();
    expect((await sound()).enabled).toBe(false);
    expect((await sound()).state).toBe('suspended');
    await pause();
    await page.locator('#audio-toggle').click();
    await page.setViewportSize({ width: 800, height: 600 });
    await page.locator('#ambience-volume').scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('ambience-settings.png') });
    await page.reload();
    await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
    expect((await sound()).volume).toBe(0.35);
    expect((await sound()).state).toBe('uninitialized');
    await page.locator('#enter-button').click();
    await expect.poll(async () => (await sound()).sourceCount).toBe(7);
    await info.attach('city-soundscape', {
      body: JSON.stringify(await sound()),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
