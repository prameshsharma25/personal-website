import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';

let server: Server, probeURL: string;
test.beforeAll(async () => {
  const bundle = await build({
    entryPoints: ['tests/fixtures/veilrun-citywire-probe.js'],
    bundle: true,
    write: false,
    format: 'esm',
    alias: { three: 'three-neon' },
  });
  const font = await readFile('public/fonts/Manrope-Latin.woff2');
  server = createServer((req, res) => {
    const js = req.url?.startsWith('/probe.js'),
      isFont = req.url === '/font.woff2';
    res.setHeader(
      'Content-Type',
      js ? 'text/javascript' : isFont ? 'font/woff2' : 'text/html'
    );
    res.end(
      js
        ? bundle.outputFiles[0].text
        : isFont
          ? font
          : '<!doctype html><title>CITYWIRE render check</title><script type="module" src="/probe.js"></script>'
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  probeURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

for (const backend of ['default', 'webgl']) {
  test(`TV renders speaking and blinking poses with a blank opaque rear (${backend})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`${probeURL}/?${backend}`);
    await page.waitForFunction(() => !!(window as any).citywireProbe);
    const result = await page.evaluate(() =>
      (window as any).citywireProbe.compare()
    );
    expect(result.difference).toBeGreaterThan(0.02);
    expect(result.rearBrightPixels).toBe(0);
    expect(result.rearOpaquePixels).toBe(640 * 320);
    // Read actual GPU pixels, so a frozen atlas uniform or missing transparent
    // portrait fails even when its JavaScript pose changes correctly.
    expect(result.mouthPixels).toBeGreaterThan(120);
    expect(result.blinkPixels).toBeGreaterThan(80);
    expect(result.displayFaces).toBe(1);
    expect(result.blankRear).toBe(true);
    expect(result.textureCount).toBe(2);
    expect(result.atlasVersion).toBe(1);
    if (backend === 'webgl') expect(result.backend).toBe('WebGL');
    await page
      .locator('canvas')
      .screenshot({ path: info.outputPath('citywire-screen.png') });
    await info.attach('gpu-comparison', {
      body: JSON.stringify(result),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });

  test(`visible TV uses cached expressions within Low upload budget (${backend})`, async ({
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
    await page.evaluate(() => {
      (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 85 });
      (window as any).veilrunTest.lookAt({ x: 66, y: 49, z: 25 });
    });
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    await expect
      .poll(async () => (await state()).television.visible)
      .toBe(true);
    await page.evaluate(() => (window as any).veilrunTest.stageBroadcast());
    await expect
      .poll(async () => (await state()).television.displayedStory)
      .toMatch(/^LIVE-/);
    const before = await state();
    await page.waitForTimeout(4000);
    const after = await state(),
      elapsed = after.elapsed - before.elapsed;
    expect(elapsed).toBeGreaterThan(2);
    expect(
      after.television.layoutUploads - before.television.layoutUploads
    ).toBeLessThanOrEqual(Math.ceil(elapsed) + 1);
    expect(
      after.television.poseUpdates - before.television.poseUpdates
    ).toBeGreaterThan(elapsed * 6);
    expect(
      after.television.poseUpdates - before.television.poseUpdates
    ).toBeLessThanOrEqual(Math.ceil(elapsed * 12) + 1);
    expect(after.television.atlasVersion).toBe(before.television.atlasVersion);
    expect(after.activity.maxAdUploadsPerFrame).toBe(1);
    await page.screenshot({ path: info.outputPath('citywire-in-city.png') });
    const preview = await page.evaluate(() =>
      (window as any).veilrunTest.broadcastPreview()
    );
    await writeFile(
      info.outputPath('citywire-artwork.png'),
      Buffer.from(preview.split(',')[1], 'base64')
    );
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 66, y: 1.8, z: 300 })
    );
    await expect
      .poll(async () => (await state()).television.visible)
      .toBe(false);
    const offscreen = (await state()).television;
    await page.waitForTimeout(800);
    expect((await state()).television.poseUpdates).toBe(offscreen.poseUpdates);
    expect((await state()).television.layoutUploads).toBe(
      offscreen.layoutUploads
    );
    await page.keyboard.press('Escape');
    const paused = (await state()).television;
    await page.waitForTimeout(500);
    expect((await state()).television.poseUpdates).toBe(paused.poseUpdates);
    await info.attach('screen-budget', {
      body: JSON.stringify({
        before: before.television,
        after: after.television,
        elapsed,
      }),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}

test('broadcast waits for voice start, closes on end, and ignores cancelled voice callbacks', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: true })
    );
    const fake = {
      speaking: false,
      pending: false,
      current: null as any,
      previous: null as any,
      getVoices: () => [],
      speak(utterance: any) {
        this.current = utterance;
        this.pending = true;
      },
      cancel() {
        this.previous = this.current;
        this.current = null;
        this.pending = false;
        this.speaking = false;
        this.previous?.onerror?.();
      },
      start() {
        this.pending = false;
        this.speaking = true;
        this.current?.onstart?.();
      },
      end() {
        this.speaking = false;
        this.current?.onend?.();
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake });
    (window as any).speechProbe = fake;
  });
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.evaluate(() => {
    (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 85 });
    (window as any).veilrunTest.lookAt({ x: 66, y: 49, z: 25 });
    (window as any).veilrunTest.stageBroadcast();
  });
  const tv = () =>
    page.evaluate(() => (window as any).neonDistrictDiagnostics().television);
  await expect.poll(async () => (await tv()).speech).toBe('queued');
  await page.waitForTimeout(200);
  expect((await tv()).pose.mouth).toBe(0);
  await page.evaluate(() => (window as any).speechProbe.start());
  await expect.poll(async () => (await tv()).pose.mouth).toBeGreaterThan(0);
  expect((await tv()).audioStory).toBe((await tv()).displayedStory);
  await page.evaluate(() => (window as any).speechProbe.end());
  await expect.poll(async () => (await tv()).pose.mouth).toBe(0);
  await page.evaluate(() =>
    (window as any).veilrunTest.stageBroadcast(
      'PLATFORM ACCESS / NIGHT ENTRANCE OPEN'
    )
  );
  await expect.poll(async () => (await tv()).speech).toBe('queued');
  await page.evaluate(() => (window as any).speechProbe.start());
  await page.evaluate(() =>
    (window as any).veilrunTest.stageBroadcast(
      'MISSING PARCEL / COURIER REQUESTED'
    )
  );
  await expect.poll(async () => (await tv()).speech).toBe('queued');
  const next = await tv();
  await page.evaluate(() => {
    (window as any).speechProbe.previous?.onstart?.();
    (window as any).speechProbe.previous?.onend?.();
  });
  expect((await tv()).speech).toBe('queued');
  expect((await tv()).audioStory).toBe(next.displayedStory);
});

test('announcement voices load late, preview safely, persist and fall back when unavailable', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('neon-district-settings-v1'))
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: true })
      );
    class Utterance {
      constructor(public text: string) {}
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: Utterance,
    });
    const events = new EventTarget();
    const speech = {
      voices: [] as any[],
      current: null as any,
      previous: null as any,
      pending: false,
      speaking: false,
      getVoices() {
        return this.voices;
      },
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      setVoices(voices: any[]) {
        this.voices = voices;
        events.dispatchEvent(new Event('voiceschanged'));
      },
      speak(utterance: any) {
        this.current = utterance;
        this.pending = true;
      },
      cancel() {
        this.previous = this.current;
        this.current = null;
        this.pending = false;
        this.speaking = false;
        this.previous?.onerror?.();
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: speech });
    (window as any).announcementProbe = speech;
  });
  const voices = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'basic' },
    { name: 'Sonia Natural', lang: 'en-GB', voiceURI: 'natural' },
    { name: 'Zarvox', lang: 'en-US', voiceURI: 'novelty' },
  ];
  const url = '/games/neon-district/index.html?diagnostics=1&test=1';
  await page.goto(url);
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.evaluate((voices) => {
    (window as any).announcementProbe.setVoices(voices);
    (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 85 });
    (window as any).veilrunTest.lookAt({ x: 66, y: 49, z: 25 });
    (window as any).veilrunTest.stageBroadcast();
  }, voices);
  await page.waitForFunction(
    () =>
      (window as any).announcementProbe.current?.voice?.name === 'Sonia Natural'
  );
  const spoken = await page.evaluate(() => {
    const u = (window as any).announcementProbe.current;
    return { text: u.text, rate: u.rate, pitch: u.pitch, lang: u.lang };
  });
  expect(spoken).toMatchObject({ rate: 0.91, pitch: 1, lang: 'en-GB' });
  expect(spoken.text).toMatch(/^Your attention, please\./);
  expect(spoken.text).not.toContain('/');
  await page.keyboard.press('Escape');
  await expect(page.locator('#announcer-voice')).toBeVisible();
  await page.locator('#announcer-preview').click();
  await expect(page.locator('#announcer-preview')).toHaveText('Stop preview');
  expect(
    await page.evaluate(() => (window as any).announcementProbe.current.text)
  ).toContain('Please stand behind the platform line.');
  await page.locator('#announcer-preview').click();
  await expect(page.locator('#announcer-voice-status')).toContainText(
    'Using Sonia Natural'
  );
  await page.locator('#announcer-voice').selectOption('basic|en-US');
  await page.locator('#announcer-preview').click();
  expect(
    await page.evaluate(
      () => (window as any).announcementProbe.current.voice.name
    )
  ).toBe('Samantha');
  await page.locator('#pause-hint').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as any).neonDistrictDiagnostics().television.voice.previewing
      )
    )
    .toBe(false);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 800, height: 600 });
  await page.locator('#announcer-preview').scrollIntoViewIfNeeded();
  const previewBounds = await page.locator('#announcer-preview').boundingBox();
  expect(previewBounds!.x + previewBounds!.width).toBeLessThanOrEqual(800);
  expect(previewBounds!.y + previewBounds!.height).toBeLessThanOrEqual(600);
  await page.screenshot({ path: info.outputPath('announcer-settings.png') });
  await page.locator('#audio-toggle').click();
  await expect(page.locator('#announcer-preview')).toBeDisabled();
  await page.goto(url);
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.evaluate(
    (voices) => (window as any).announcementProbe.setVoices(voices),
    [voices[1]]
  );
  expect(
    await page.evaluate(
      () => (window as any).neonDistrictDiagnostics().television.voice.selected
    )
  ).toBe('Sonia Natural');
  expect(await page.locator('#announcer-voice').inputValue()).toBe(
    'basic|en-US'
  );
  await page.evaluate(
    (voices) => (window as any).announcementProbe.setVoices(voices),
    voices
  );
  expect(
    await page.evaluate(
      () => (window as any).neonDistrictDiagnostics().television.voice.selected
    )
  ).toBe('Samantha');
  expect(errors).toEqual([]);
});

test('missing speech support keeps live captions and disables voice preview', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: true })
    );
    Object.defineProperty(window, 'speechSynthesis', { value: undefined });
  });
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.evaluate(() => (window as any).veilrunTest.stageBroadcast());
  await expect(page.locator('#citywire-voice-panel')).toContainText(
    'NIGHT SERVICE RESTORED'
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('#announcer-voice')).toBeDisabled();
  await expect(page.locator('#announcer-preview')).toBeDisabled();
  await expect(page.locator('#announcer-voice-status')).toContainText(
    'News captions remain on'
  );
  expect(errors).toEqual([]);
});
