import { expect, test, type Locator } from '@playwright/test';

const portraitSelector = '[data-research-protein]';

async function backbone(portrait: Locator) {
  return portrait.locator('svg[role="img"] > path').getAttribute('d');
}

async function ribbonPaths(portrait: Locator) {
  return portrait
    .locator('[data-fold-ribbons] > path')
    .evaluateAll((paths) =>
      paths
        .sort(
          (a, b) =>
            Number(a.getAttribute('data-ribbon-segment')) -
            Number(b.getAttribute('data-ribbon-segment'))
        )
        .map((path) => path.getAttribute('d'))
    );
}

async function ribbonFits(portrait: Locator) {
  return portrait.locator('[data-fold-ribbons]').evaluate((element) => {
    const box = (element as SVGGraphicsElement).getBBox();
    return (
      [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
      box.x >= 60 &&
      box.y >= 20 &&
      box.x + box.width <= 420 &&
      box.y + box.height <= 270
    );
  });
}

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

test('both 2D folds fit desktop and phone cards with working keyboard controls and page scrolling', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/experience');
  const portrait = page.locator(portraitSelector);
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait.locator('canvas, [data-molecule]')).toHaveCount(0);
  const ground = portrait.getByRole('button', {
    name: 'Ground state',
    exact: true,
  });
  const alternative = portrait.getByRole('button', {
    name: 'Alternative state',
    exact: true,
  });
  const initial = await backbone(portrait);
  const originalRibbons = await ribbonPaths(portrait);
  expect(originalRibbons.length).toBeGreaterThan(0);
  await alternative.focus();
  await alternative.press('Space');
  await expect(alternative).toHaveAttribute('aria-pressed', 'true');
  await expect(ground).toHaveAttribute('aria-pressed', 'false');
  expect(await backbone(portrait)).not.toBe(initial);
  const changedRibbons = await ribbonPaths(portrait);
  expect(changedRibbons.length).toBe(originalRibbons.length);
  expect(changedRibbons).not.toEqual(originalRibbons);
  await ground.focus();
  await ground.press('Enter');
  expect(await backbone(portrait)).toBe(initial);
  expect(await ribbonPaths(portrait)).toEqual(originalRibbons);

  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const state of [ground, alternative]) {
      await state.click();
      await portrait.scrollIntoViewIfNeeded();
      expect(
        await portrait.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return Array.from(
            element.querySelectorAll('button, figcaption, svg[role="img"]')
          ).every((child) => {
            const rect = child.getBoundingClientRect();
            if (rect.width === 0) return true;
            return (
              rect.left >= box.left - 1 &&
              rect.right <= box.right + 1 &&
              rect.bottom <= box.bottom + 1
            );
          });
        })
      ).toBe(true);
      expect(await ribbonFits(portrait)).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true);
    }
    if (width === 1440 || width === 390 || width === 320) {
      await portrait.screenshot({
        path: test.info().outputPath(`alternative-fold-${width}.png`),
      });
    }
  }
  const path = await backbone(portrait);
  const drawing = (await portrait.locator('svg[role="img"]').boundingBox())!;
  await page.mouse.move(
    drawing.x + drawing.width / 2,
    drawing.y + drawing.height / 2
  );
  const scroll = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll);
  expect(await backbone(portrait)).toBe(path);
  expect(errors).toEqual([]);
});

test('autoplay rearranges the same chain in both directions and pauses without WebGL', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes('webgl')) return null;
      return Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
  });
  await page.goto('/experience');
  const portrait = page.locator(portraitSelector);
  await portrait.scrollIntoViewIfNeeded();
  await portrait
    .getByRole('button', { name: 'Ground state', exact: true })
    .click();
  const initial = await backbone(portrait);
  const initialRibbons = await ribbonPaths(portrait);
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await portrait.getByRole('button', { name: 'Play fold animation' }).click();
  await expect(portrait).toHaveAttribute('data-animating', 'true');
  await page.clock.runFor(4300);
  await expect(
    portrait.getByText('Changing fold', { exact: true })
  ).toBeVisible();
  expect(await backbone(portrait)).not.toBe(initial);
  const moving = await ribbonPaths(portrait);
  expect(moving.length).toBe(initialRibbons.length);
  expect(moving).not.toEqual(initialRibbons);
  expect(await ribbonFits(portrait)).toBe(true);
  await portrait.getByRole('button', { name: 'Pause fold animation' }).click();
  const paused = await backbone(portrait);
  const pausedRibbons = await ribbonPaths(portrait);
  await page.clock.runFor(2000);
  expect(await backbone(portrait)).toBe(paused);
  expect(await ribbonPaths(portrait)).toEqual(pausedRibbons);
  await portrait.getByRole('button', { name: 'Play fold animation' }).click();
  await page.clock.runFor(2400);
  await expect(
    portrait.getByRole('button', { name: 'Alternative state', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  const other = await backbone(portrait);
  expect(other).not.toBe(initial);
  await page.clock.runFor(3800);
  await expect(
    portrait.getByText('Changing fold', { exact: true })
  ).toBeVisible();
  expect(await backbone(portrait)).not.toBe(other);
  await page.clock.runFor(2500);
  await expect(
    portrait.getByRole('button', { name: 'Ground state', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(await backbone(portrait)).toBe(initial);
  expect(await ribbonPaths(portrait)).toEqual(initialRibbons);
});

test('motion suspends offscreen and in hidden tabs, and reduced motion still allows state selection', async ({
  page,
}) => {
  await page.goto('/experience');
  const portrait = page.locator(portraitSelector);
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait).toHaveAttribute('data-animating', 'true');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(portrait).toHaveAttribute('data-animating', 'false');
  const offscreen = await backbone(portrait);
  await page.waitForTimeout(250);
  expect(await backbone(portrait)).toBe(offscreen);
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait).toHaveAttribute('data-animating', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(portrait).toHaveAttribute('data-animating', 'false');
  const hidden = await backbone(portrait);
  await page.waitForTimeout(250);
  expect(await backbone(portrait)).toBe(hidden);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(portrait).toHaveAttribute('data-animating', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(portrait).toHaveAttribute('data-animating', 'false');
  await expect(
    portrait.getByRole('button', { name: /fold animation/ })
  ).toHaveCount(0);
  await portrait
    .getByRole('button', { name: 'Alternative state', exact: true })
    .click();
  await expect(
    portrait.getByRole('button', { name: 'Alternative state', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  const reduced = await backbone(portrait);
  await page.waitForTimeout(300);
  expect(await backbone(portrait)).toBe(reduced);
});

test('both fold illustrations and research content remain visible without JavaScript', async ({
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
  const portrait = page.locator(portraitSelector);
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait.getByRole('img')).toBeVisible();
  await expect(portrait.locator('figcaption button svg')).toHaveCount(2);
  await expect(
    portrait.getByRole('button', { name: 'Ground state', exact: true })
  ).toBeDisabled();
  await expect(
    portrait.getByRole('button', { name: 'Alternative state', exact: true })
  ).toBeDisabled();
  await expect(
    page.getByRole('heading', {
      name: 'Protein Structure & Fold Switching',
      exact: true,
    })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Explore My Research' }).click();
  await expect(page.locator('#research')).toBeInViewport();
  await context.close();
});
