import { test, expect, type Frame, type Page } from '@playwright/test';

type Diagnostics = {
  backend: string;
  elapsed: number;
  paused: boolean;
  position: { x: number; y: number; z: number };
  health: number;
  credits: number;
  missionStage: number;
  quality: string;
  equipment: string;
  calls: number;
  triangles: number;
  activeCrowd: number;
  crowdBudget: number;
  effectiveQuality: string;
  visibleScreens: number;
  activity: {
    crowd: number;
    traffic: number;
    citizens: number;
    hud: number;
    adTextures: number;
    maxAdUploadsPerFrame: number;
  };
};

declare global {
  interface Window {
    neonDistrictDiagnostics: () => Diagnostics;
  }
}

const runtime = '/games/neon-district/index.html?diagnostics=1';
async function diagnostics(page: Page | Frame) {
  return page.evaluate(() => window.neonDistrictDiagnostics());
}
async function ready(page: Page) {
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
}

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
test.setTimeout(120000);

test('website entry is discoverable, responsive, and loads the engine only on request', async ({
  page,
  request,
}) => {
  const runtimeRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/runtime/'))
      runtimeRequests.push(request.url());
  });
  const legacy = await request.get('/games', { maxRedirects: 0 });
  expect(legacy.status()).toBe(307);
  expect(legacy.headers().location).toBe('/veilrun');
  await page.goto('/');
  await expect(
    page.getByRole('region', { name: 'VEILRUN', exact: true })
  ).toHaveCount(0);
  await page.goto('/posts');
  await expect(
    page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('link', { name: 'Games', exact: true, includeHidden: true })
  ).toHaveCount(0);
  expect(runtimeRequests).toEqual([]);
  await page
    .getByRole('region', { name: 'VEILRUN', exact: true })
    .getByRole('link', { name: 'Play Veilrun', exact: true })
    .click();
  await expect(page).toHaveURL(/\/veilrun$/);
  await expect(page.locator('h1')).toHaveText('VEILRUN');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://prameshsharma.com/veilrun'
  );
  await expect(
    page.locator('iframe[title="VEILRUN: Night Dispatch game"]')
  ).toHaveCount(0);
  expect(runtimeRequests).toEqual([]);
  expect(await (await request.get('/sitemap.xml')).text()).toContain(
    'https://prameshsharma.com/veilrun'
  );
  await page.getByRole('button', { name: 'Above the roofs' }).click();
  await expect(
    page.getByRole('button', { name: 'Above the roofs' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByText('Thousand Eaves, Kabuki Ward', { exact: true })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Street level' }).click();
  await page.screenshot({
    path: '.local/neon-website-desktop.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(
    page.getByRole('button', { name: 'Play VEILRUN' })
  ).toBeInViewport();
  await page.getByRole('button', { name: 'Play VEILRUN' }).click();
  const game = page.frameLocator(
    'iframe[title="VEILRUN: Night Dispatch game"]'
  );
  await expect(game.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await expect(
    page.getByRole('dialog', { name: 'VEILRUN game' })
  ).toBeVisible();
  const frameBounds = await page
    .locator('iframe[title="VEILRUN: Night Dispatch game"]')
    .boundingBox();
  expect(frameBounds?.height).toBe(800);
  await game.getByRole('button', { name: 'Enter the city' }).click();
  await expect(game.locator('#hud')).toBeVisible();
  const gameElement = await page
    .locator('iframe[title="VEILRUN: Night Dispatch game"]')
    .elementHandle();
  const gameFrame = await gameElement!.contentFrame();
  await expect
    .poll(() => gameFrame!.evaluate(() => !!document.pointerLockElement))
    .toBe(true);
  await expect(page.getByRole('button', { name: 'Exit city' })).toBeHidden();
  expect(
    await page
      .locator('iframe[title="VEILRUN: Night Dispatch game"]')
      .boundingBox()
  ).toEqual(frameBounds);
  await page.keyboard.press('Escape');
  await expect(game.locator('#pause-hint')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exit city' })).toBeVisible();
  expect(
    await page
      .locator('iframe[title="VEILRUN: Night Dispatch game"]')
      .boundingBox()
  ).toEqual(frameBounds);
  await page.setViewportSize({ width: 1280, height: 600 });
  await game.locator('#player-tools summary').click();
  await game.locator('#export-save').scrollIntoViewIfNeeded();
  await expect(game.locator('#export-save')).toBeInViewport();
  await game
    .getByRole('button', { name: 'Remap Forward', exact: true })
    .focus();
  await expect(
    game.getByRole('button', { name: 'Remap Forward', exact: true })
  ).toBeInViewport();
  await game.locator('#pause-hint').scrollIntoViewIfNeeded();
  await expect(game.locator('#pause-hint')).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Fullscreen ⤢', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await page
    .getByRole('button', { name: 'Exit fullscreen ↙', exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(false);
  await page.getByRole('button', { name: 'Exit city' }).click();
  await expect(
    page.locator('iframe[title="VEILRUN: Night Dispatch game"]')
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Play VEILRUN' })
  ).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
    'hidden'
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: '.local/neon-website-mobile.png',
    fullPage: true,
  });
});

test('WebGPU gameplay supports movement, pause, equipment, respawn, and legacy saves', async ({
  page,
}) => {
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (
      request.url().startsWith('http') &&
      new URL(request.url()).hostname !== '127.0.0.1'
    )
      externalRequests.push(request.url());
  });
  await page.addInitScript(() => {
    // Existing prototype saves stay valid when hosted on the same origin.
    localStorage.setItem('neon-district-credits', '3210');
    localStorage.setItem('neon-district-reputation', '17');
    localStorage.setItem('neon-district-mission', '2');
    localStorage.setItem('neon-district-starter-grant-v1', 'true');
    localStorage.setItem('neon-katana-owned', 'true');
  });
  await page.goto(runtime);
  await ready(page);
  expect((await diagnostics(page)).credits).toBe(3210);
  expect((await diagnostics(page)).missionStage).toBe(2);
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  const before = await diagnostics(page);
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => (await diagnostics(page)).position.z)
    .toBeLessThan(before.position.z - 2);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Digit1');
  await expect
    .poll(async () => (await diagnostics(page)).equipment)
    .toBe('hands');
  await page.keyboard.press('Digit2');
  await expect
    .poll(async () => (await diagnostics(page)).equipment)
    .toBe('grapple');
  await page.keyboard.press('KeyR');
  await expect(page.locator('#health-value')).toHaveText('100');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-hint')).toBeVisible();
  const paused = await diagnostics(page);
  await page.waitForTimeout(700);
  expect((await diagnostics(page)).elapsed).toBe(paused.elapsed);
  expect((await diagnostics(page)).position).toEqual(paused.position);
  expect((await diagnostics(page)).activity).toEqual(paused.activity);
  await page.locator('#quality-select').selectOption('PERFORMANCE');
  await page.locator('#audio-volume').focus();
  await page.keyboard.press('Home');
  for (let step = 0; step < 7; step++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#audio-volume')).toHaveValue('35');
  await page.locator('#audio-toggle').click();
  await expect(page.locator('#audio-toggle')).toHaveText('AUDIO OFF');
  await page.locator('#pause-hint').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  await expect
    .poll(async () => (await diagnostics(page)).elapsed)
    .toBeGreaterThan(paused.elapsed + 0.3);
  await page.keyboard.press('KeyH');
  await expect(page.locator('#help')).toBeVisible();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(true);
  await page.locator('#help-close').click();
  await page.locator('#pause-hint').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  const state = await diagnostics(page);
  expect(state.calls).toBeGreaterThan(0);
  expect(state.triangles).toBeGreaterThan(0);
  await page.screenshot({ path: '.local/neon-playtest.png' });
  await page.reload();
  await ready(page);
  await expect(page.locator('#quality-select')).toHaveValue('PERFORMANCE');
  await expect(page.locator('#audio-toggle')).toHaveText('AUDIO OFF');
  await expect(page.locator('#audio-volume')).toHaveValue('35');
  expect((await diagnostics(page)).credits).toBe(3210);
  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test('WebGL compatibility renderer starts and accepts movement', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${runtime}&renderer=webgl`);
  await ready(page);
  expect((await diagnostics(page)).backend).toBe('WEBGL2');
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  const before = await diagnostics(page);
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => (await diagnostics(page)).position.z)
    .toBeLessThan(before.position.z - 1);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-hint')).toBeVisible();
  expect(errors).toEqual([]);
});

test('quality settings bound nearby crowds and background work while movement stays responsive', async ({
  page,
}) => {
  await page.goto(runtime);
  await ready(page);
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  await page.keyboard.press('Escape');
  for (const [mode, limit] of [
    ['PERFORMANCE', 100],
    ['BALANCED', 220],
    ['QUALITY', 400],
  ] as const) {
    await page.locator('#quality-select').selectOption(mode);
    const state = await diagnostics(page);
    expect(state.crowdBudget).toBe(limit);
    expect(state.activeCrowd).toBeGreaterThan(0);
    expect(state.activeCrowd).toBeLessThanOrEqual(limit);
  }
  await page.locator('#quality-select').selectOption('BALANCED');
  await page.locator('#pause-hint').click();
  await expect.poll(async () => (await diagnostics(page)).paused).toBe(false);
  const before = await diagnostics(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2000);
  await page.keyboard.up('KeyW');
  const after = await diagnostics(page);
  const elapsed = after.elapsed - before.elapsed;
  expect(after.position.z).toBeLessThan(before.position.z - 2);
  expect(after.activity.hud - before.activity.hud).toBeLessThanOrEqual(
    Math.ceil(elapsed * 8) + 1
  );
  expect(after.activity.crowd - before.activity.crowd).toBeLessThanOrEqual(
    Math.ceil(elapsed * 24) + 2
  );
  expect(after.activity.maxAdUploadsPerFrame).toBeLessThanOrEqual(2);
  expect(after.activeCrowd).toBeLessThanOrEqual(after.crowdBudget);
});

test('disabled graphics produces recovery actions instead of an endless loader', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (String(args[0]).startsWith('webgl')) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto(runtime);
  await expect(page.getByRole('alert')).toContainText(
    'THE CITY COULD NOT START'
  );
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'USE WEBGL' })).toBeVisible();
});

test('a failed game chunk has a usable retry screen', async ({ page }) => {
  await page.route('**/runtime/main-*.js', (route) => route.abort());
  await page.goto(runtime);
  await expect(page.getByRole('alert')).toContainText(
    'THE CITY COULD NOT START'
  );
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible();
});

test('blocked browser storage still allows the city to start', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('Storage disabled', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage disabled', 'SecurityError');
    };
  });
  await page.goto(runtime);
  await ready(page);
  expect((await diagnostics(page)).credits).toBeGreaterThan(0);
});

test('touch visitors get a desktop requirement without downloading the game', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await page.goto('/games/veilrun');
    await page.getByRole('button', { name: 'Play VEILRUN' }).click();
    await expect(page.getByRole('status')).toContainText('keyboard and mouse');
    await expect(
      page.locator('iframe[title="VEILRUN: Night Dispatch game"]')
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});
