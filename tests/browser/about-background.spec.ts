import { test, expect, type Page } from '@playwright/test';

const scene = '[data-cell-scene]';
const parts = `${scene} [data-cell-part]`;

async function scrollTo(page: Page, top: number) {
  await page.evaluate((y) => {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
  }, top);
}

async function transforms(page: Page) {
  return page
    .locator(parts)
    .evaluateAll((items) =>
      items.map((item) => getComputedStyle(item).transform)
    );
}

test('cell scenery has independent scroll depth and keeps section navigation usable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await expect(page.locator(parts)).toHaveCount(11);
  await expect(page.locator('[data-background-protein]')).toHaveCount(0);
  await expect(
    page.locator(`${scene} canvas, ${scene} [tabindex]`)
  ).toHaveCount(0);
  await expect(page.locator(scene)).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator(scene)).toHaveCSS('pointer-events', 'none');
  const heights = await page.locator(scene).evaluate((element) => ({
    scene: element.clientHeight,
    page: element.parentElement!.clientHeight,
  }));
  expect(heights.scene).toBe(heights.page);
  const initial = await transforms(page);
  await page.screenshot({
    path: test.info().outputPath('cell-desktop-top.png'),
    animations: 'disabled',
  });
  await scrollTo(page, 450);
  await expect.poll(() => transforms(page)).not.toEqual(initial);
  const movement = await page
    .locator(parts)
    .evaluateAll((items) =>
      items
        .slice(0, 2)
        .map((item) =>
          parseFloat((item as HTMLElement).style.getPropertyValue('--travel-y'))
        )
    );
  expect(movement[0]).toBeGreaterThan(10);
  expect(movement[1]).toBeGreaterThan(movement[0]);
  await page.screenshot({
    path: test.info().outputPath('cell-desktop-scrolled.png'),
    animations: 'disabled',
  });
  await scrollTo(page, 0);
  await expect.poll(() => transforms(page)).toEqual(initial);
  const nav = page.getByRole('navigation', { name: 'About Page Sections' });
  await nav.getByRole('link', { name: 'Research', exact: true }).click();
  await expect(page).toHaveURL(/#research$/);
  await expect(page.locator('#research')).toBeInViewport();
  await page.screenshot({
    path: test.info().outputPath('cell-research.png'),
    animations: 'disabled',
  });
  await nav.getByRole('link', { name: 'Papers', exact: true }).click();
  await expect(page).toHaveURL(/#publications$/);
  await expect(page.locator('#publications')).toBeInViewport();
  await page
    .getByRole('link', { name: 'Contact', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.locator(scene)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('cell scene respects reduced motion and fits narrow screens', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'reduced');
  const initial = await transforms(page);
  await scrollTo(page, 500);
  expect(await transforms(page)).toEqual(initial);
  await scrollTo(page, 0);
  await page.screenshot({
    path: test.info().outputPath('cell-mobile.png'),
    animations: 'disabled',
  });
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  }
  const ids = await page
    .locator(`${scene} [id]`)
    .evaluateAll((elements) => elements.map((element) => element.id));
  expect(new Set(ids).size).toBe(ids.length);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await scrollTo(page, 400);
  await expect.poll(() => transforms(page)).not.toEqual(initial);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'reduced');
  expect(await transforms(page)).toEqual(initial);
});

test('hidden cell scenery pauses updates and resumes at the current scroll position', async ({
  page,
}) => {
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  const initial = await transforms(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'paused');
  await scrollTo(page, 400);
  expect(await transforms(page)).toEqual(initial);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await expect.poll(() => transforms(page)).not.toEqual(initial);
});

test('cell artwork and readable content survive without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/experience');
    await expect(page.locator(parts)).toHaveCount(11);
    await expect(page.locator(scene)).toHaveAttribute('data-motion', 'static');
    await expect(
      page.getByRole('heading', { name: 'The Questions Behind The Work', exact: true })
    ).toBeVisible();
    await page
      .getByRole('navigation', { name: 'About Page Sections' })
      .getByRole('link', { name: 'Research', exact: true })
      .click();
    await expect(page).toHaveURL(/#research$/);
    await expect(page.locator('#research')).toBeInViewport();
  } finally {
    await context.close();
  }
});

test('cell life continues at rest, mitochondria divide, and vesicles travel between organelles', async ({
  page,
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await page.clock.runFor(800);
  const mitochondrion = page.locator('[data-cell-part="mitochondrion"]');
  const fission = mitochondrion.locator('[data-cell-fission]');
  const drift = mitochondrion.locator('[data-cell-drift]');
  const initialDrift = await drift.getAttribute('style');
  await expect(fission).toHaveAttribute('data-stage', 'growing');
  const parent = await fission
    .locator('[data-fission-outline]')
    .getAttribute('d');
  await page.screenshot({
    path: test.info().outputPath('living-cell-growing.png'),
  });
  await page.clock.runFor(6000);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(await drift.getAttribute('style')).not.toBe(initialDrift);
  await expect(fission).toHaveAttribute('data-stage', 'constricting');
  expect(
    await fission.locator('[data-fission-outline]').getAttribute('d')
  ).not.toBe(parent);
  await page.clock.runFor(8000);
  await expect(fission).toHaveAttribute('data-stage', 'separated');
  const daughters = await fission
    .locator('[data-fission-outline]')
    .getAttribute('d');
  expect(daughters!.match(/Z/g)).toHaveLength(2);
  await page.screenshot({
    path: test.info().outputPath('living-cell-divided.png'),
  });
  const transport = page.locator('[data-cell-part="golgi"]');
  await transport.scrollIntoViewIfNeeded();
  await page.clock.runFor(300);
  const cargo = transport.locator('[data-cell-cargo]').first();
  const before = await cargo.getAttribute('transform');
  await page.clock.runFor(4000);
  expect(await cargo.getAttribute('transform')).not.toBe(before);
  await page.screenshot({
    path: test.info().outputPath('living-cell-transport.png'),
  });
  await scrollTo(
    page,
    await page
      .locator('#publications')
      .evaluate((element) => element.getBoundingClientRect().top + scrollY)
  );
  await page.clock.runFor(300);
  expect(
    await mitochondrion.evaluate(
      (element) => element.getBoundingClientRect().bottom
    )
  ).toBeLessThan(-120);
  // IntersectionObserver runs on the browser's rendering cycle, outside
  // Playwright's accelerated animation clock. Wait for offscreen culling.
  await expect
    .poll(async () => {
      const before = await fission
        .locator('[data-fission-outline]')
        .getAttribute('d');
      await page.clock.runFor(1000);
      return (
        (await fission.locator('[data-fission-outline]').getAttribute('d')) ===
        before
      );
    })
    .toBe(true);
  const offscreenFission = await fission
    .locator('[data-fission-outline]')
    .getAttribute('d');
  await page.clock.runFor(4000);
  expect(
    await fission.locator('[data-fission-outline]').getAttribute('d')
  ).toBe(offscreenFission);
});

test('cell animation pauses without losing its place and switches to a still reduced-motion scene', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/experience');
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await page.clock.runFor(1000);
  const drift = page.locator('[data-cell-drift]').first();
  const moving = await drift.getAttribute('style');
  await page.getByRole('button', { name: 'Pause cell', exact: true }).click();
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'paused');
  const paused = await drift.getAttribute('style');
  await page.clock.runFor(8000);
  expect(await drift.getAttribute('style')).toBe(paused);
  await page.getByRole('button', { name: 'Resume cell', exact: true }).click();
  await page.clock.runFor(1000);
  expect(await drift.getAttribute('style')).not.toBe(moving);
  expect(await drift.getAttribute('style')).not.toBe(paused);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'reduced');
  await expect(
    page.getByRole('button', { name: 'Cell motion off' })
  ).toBeDisabled();
  const still = await page.locator(scene).innerHTML();
  await page.clock.runFor(8000);
  expect(await page.locator(scene).innerHTML()).toBe(still);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator(scene)).toHaveAttribute('data-motion', 'playing');
  await page.clock.runFor(1000);
  expect(await page.locator(scene).innerHTML()).not.toBe(still);
});
