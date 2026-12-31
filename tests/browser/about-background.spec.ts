import { test, expect } from '@playwright/test';

const scene = '[data-biology-renderer="about"]';
const stage = `${scene} [data-render-count]`;

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

test('About uses one 3D landscape, moves with scrolling, and keeps navigation usable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  await expect(page.locator(`${scene} canvas`)).toHaveCount(1);
  await expect(page.locator('[data-cell-scene]')).toHaveAttribute(
    'aria-hidden',
    'true'
  );
  await expect(page.locator('[data-cell-scene]')).toHaveCSS(
    'pointer-events',
    'none'
  );
  const canvas = page.locator(`${scene} canvas`);
  const before = await canvas.screenshot();
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe('1');
  expect(await canvas.screenshot()).not.toEqual(before);
  const nav = page.getByRole('navigation', { name: 'About Page Sections' });
  for (const [label, id] of [
    ['Research', 'research'],
    ['Papers', 'publications'],
  ]) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp('#' + id + '$'));
    await expect(page.locator('#' + id)).toBeInViewport();
  }
  await page
    .getByRole('link', { name: 'Contact', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.locator(scene)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('About motion pauses, resumes, and stops while the tab is hidden', async ({
  page,
}) => {
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  await page.getByRole('button', { name: 'Pause cell', exact: true }).click();
  await expect(page.locator('[data-cell-scene]')).toHaveAttribute(
    'data-motion',
    'paused'
  );
  await page.waitForTimeout(100);
  const frames = await page.locator(stage).getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    frames
  );
  await page.getByRole('button', { name: 'Resume cell', exact: true }).click();
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe(frames);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenFrames = await page
    .locator(stage)
    .getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    hiddenFrames
  );
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe(hiddenFrames);
});

test('About respects reduced motion and remains readable at narrow widths', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  await expect(
    page.getByRole('button', { name: 'Still view', exact: true })
  ).toBeDisabled();
  await page.waitForTimeout(150);
  const before = await page.locator(stage).getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    before
  );
  const resolution = await page
    .locator(`${scene} canvas`)
    .evaluate((el: HTMLCanvasElement) => ({
      pixels: el.width,
      width: el.clientWidth,
    }));
  expect(resolution.pixels).toBeLessThanOrEqual(resolution.width);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  }
});

test('About keeps its rendered artwork and content without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto('/experience');
  await expect(
    page.getByRole('heading', {
      name: 'The Questions Behind The Work',
      exact: true,
    })
  ).toBeVisible();
  const image = page.locator('figure img').first();
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      image.evaluate(
        (el: HTMLImageElement) => el.complete && el.naturalWidth > 0
      )
    )
    .toBe(true);
  await expect(page.locator('[data-cell-scene] canvas')).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'About Page Sections' })
    .getByRole('link', { name: 'Research', exact: true })
    .click();
  await expect(page.locator('#research')).toBeInViewport();
  await context.close();
});
