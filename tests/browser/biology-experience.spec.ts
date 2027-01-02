import { test, expect } from '@playwright/test';
const renderer = '[data-biology-renderer="journey"]';
const stage = `${renderer} [data-render-count]`;

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

test('Why Biology scrolls through six distinct 3D scenes with a modern-division comparison', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const journey = page.getByRole('region', { name: 'Why Biology' });
  const controls = journey.getByRole('group', { name: 'Choose a scale' });
  await controls
    .getByRole('button', { name: 'The cosmos', exact: true })
    .click();
  await expect(page.locator(renderer)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  expect(
    Number(await page.locator(stage).getAttribute('data-render-count'))
  ).toBeGreaterThan(0);
  const screenshots: Buffer[] = [];
  for (const [index, label] of [
    'The cosmos',
    'Early Earth',
    'A boundary',
    'Living chemistry',
    'A first cell',
    'And then, us',
  ].entries()) {
    await controls.getByRole('button', { name: label, exact: true }).click();
    await expect(journey.locator('figure')).toHaveAttribute(
      'data-chapter',
      String(index)
    );
    await expect(journey.locator('figure')).toBeInViewport();
    await page.waitForTimeout(80);
    screenshots.push(await page.locator(`${renderer} canvas`).screenshot());
  }
  for (let i = 1; i < screenshots.length; i++)
    expect(screenshots[i].equals(screenshots[i - 1])).toBe(false);
  await expect(journey.locator('[data-cell-phase]')).toHaveText(
    'A cell at work'
  );
  await journey.getByRole('button', { name: 'Meiosis', exact: true }).click();
  await expect(journey.locator('figcaption')).toContainText('4 cells');
  await expect(journey.locator('figure')).toHaveAttribute(
    'data-division',
    'meiosis'
  );
  await journey.getByRole('button', { name: 'Mitosis', exact: true }).click();
  await expect(journey.locator('figcaption')).toContainText('2 cells');
  // Scrolling the text alone selects its matching visual.
  await journey
    .locator('article')
    .nth(2)
    .evaluate((el) =>
      window.scrollTo({
        top:
          el.getBoundingClientRect().top +
          scrollY +
          el.clientHeight / 2 -
          innerHeight * 0.5,
        behavior: 'instant',
      })
    );
  await expect(journey.locator('figure')).toHaveAttribute('data-chapter', '2');
  await expect(
    page.getByRole('heading', { name: 'Why Biology', exact: true })
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the detailed modern cell pauses and changing division starts from its anatomy', async ({
  page,
}) => {
  await page.goto('/');
  const journey = page.locator('#why-biology');
  await journey
    .getByRole('group', { name: 'Choose a scale' })
    .getByRole('button', { name: 'And then, us', exact: true })
    .click();
  await expect(page.locator(renderer)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  await expect(journey.locator('[data-cell-phase]')).toHaveText(
    'A cell at work'
  );
  // Let the fallback image's entrance fade finish before comparing pixels.
  await expect(page.locator(`${renderer} img`)).toHaveCSS('opacity', '0');
  const count = await page.locator(stage).getAttribute('data-render-count');
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe(count);
  await journey
    .getByRole('button', { name: 'Pause motion', exact: true })
    .click();
  await page.waitForTimeout(100);
  const frozen = await page.locator(`${renderer} canvas`).screenshot();
  await page.waitForTimeout(200);
  expect(
    frozen.equals(await page.locator(`${renderer} canvas`).screenshot())
  ).toBe(true);
  await journey.getByRole('button', { name: 'Meiosis', exact: true }).click();
  await expect(page.locator(stage)).toHaveAttribute(
    'data-division-phase',
    'A cell at work'
  );
  await expect(page.locator(stage)).toHaveAttribute('data-visible-cells', '1');
  await expect(
    journey.getByRole('button', { name: 'Play motion', exact: true })
  ).toBeVisible();
});

test('life motion is live, pausable, idle offscreen, and responsive to motion preferences', async ({
  page,
}) => {
  await page.goto('/');
  const journey = page.locator('#why-biology');
  await journey
    .getByRole('group', { name: 'Choose a scale' })
    .getByRole('button', { name: 'Living chemistry', exact: true })
    .click();
  await expect(page.locator(renderer)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  const frames = await page.locator(stage).getAttribute('data-render-count');
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe(frames);
  await journey
    .getByRole('button', { name: 'Pause motion', exact: true })
    .click();
  await page.waitForTimeout(100);
  const paused = await page.locator(stage).getAttribute('data-render-count');
  await page.waitForTimeout(200);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    paused
  );
  await journey
    .getByRole('button', { name: 'Play motion', exact: true })
    .click();
  await expect
    .poll(() => page.locator(stage).getAttribute('data-render-count'))
    .not.toBe(paused);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  const offscreen = await page.locator(stage).getAttribute('data-render-count');
  await page.waitForTimeout(200);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    offscreen
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await journey
    .getByRole('group', { name: 'Choose a scale' })
    .getByRole('button', { name: 'A first cell', exact: true })
    .click();
  await expect(
    journey.getByRole('button', { name: 'Still view', exact: true })
  ).toBeDisabled();
  await page.waitForTimeout(100);
  const reduced = await page.locator(stage).getAttribute('data-render-count');
  await page.waitForTimeout(200);
  expect(await page.locator(stage).getAttribute('data-render-count')).toBe(
    reduced
  );
});

test('mobile story keeps the model and reading area separate without trapping scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const journey = page.locator('#why-biology');
  await journey
    .getByRole('group', { name: 'Choose a scale' })
    .getByRole('button', { name: 'Living chemistry', exact: true })
    .click();
  await expect(page.locator(renderer)).toHaveAttribute(
    'data-renderer-state',
    'ready'
  );
  const figure = journey.locator('figure');
  const box = (await figure.boundingBox())!;
  expect(box.height).toBeLessThan(844 * 0.5);
  const headline = (await journey
    .locator('article')
    .nth(3)
    .locator('h3')
    .boundingBox())!;
  expect(headline.y).toBeGreaterThan(box.y + box.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390
  );
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const scroll = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll);
  await page.screenshot({
    path: test.info().outputPath('why-biology-mobile.png'),
  });
});

test('static science artwork survives WebGL failure and JavaScript-free navigation', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      kind: string,
      ...args: unknown[]
    ) {
      if (kind.startsWith('webgl') || kind === 'experimental-webgl')
        return null;
      return original.apply(this, [kind, ...args] as Parameters<
        typeof original
      >);
    } as typeof original;
  });
  await page.goto('/');
  const journey = page.locator('#why-biology');
  await journey
    .getByRole('group', { name: 'Choose a scale' })
    .getByRole('button', { name: 'A boundary', exact: true })
    .click();
  await expect(page.locator(renderer)).toHaveAttribute(
    'data-renderer-state',
    'fallback'
  );
  await expect
    .poll(() =>
      page
        .locator(`${renderer} img`)
        .evaluate((el: HTMLImageElement) => el.naturalWidth)
    )
    .toBeGreaterThan(0);
  await expect(page.locator(`${renderer} img`)).toHaveCSS('opacity', '1');
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
  });
  const nojs = await context.newPage();
  await nojs.goto('/');
  await expect(
    nojs.getByRole('heading', { name: 'Why Biology', exact: true })
  ).toBeVisible();
  await expect(nojs.locator('#why-biology article')).toHaveCount(6);
  await nojs.locator('#why-biology img').scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      nojs
        .locator('#why-biology img')
        .evaluate((el: HTMLImageElement) => el.naturalWidth)
    )
    .toBeGreaterThan(0);
  await nojs.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'About', exact: true }).click();
  await expect(nojs).toHaveURL(/\/experience$/);
  await context.close();
});
