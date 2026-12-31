import { test, expect, type Page } from '@playwright/test';

const study = '[data-scale-study]';
const protein = `${study} [data-molecule="pyruvateKinase"]`;
const anatomy = `${study} [data-render-count]`;

test.use({ deviceScaleFactor: 2 });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

async function openStudy(page: Page) {
  await page.goto('/experience');
  await page.locator(study).scrollIntoViewIfNeeded();
  await expect(page.locator(protein)).toHaveAttribute('data-viewer', 'ready');
  await expect(page.locator(`${study} [data-ready]`)).toHaveAttribute(
    'data-ready',
    'true'
  );
}

test('protein and blood cell rotate directly and reset without capturing page scrolling', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStudy(page);
  for (const selector of [`${protein} [role="group"]`, anatomy]) {
    const control = page.locator(selector);
    const canvas = control.locator('canvas');
    // Compare the model, without the keyboard focus ring changing the image.
    const capture = async () => {
      await control.evaluate((element: HTMLElement) => element.blur());
      return canvas.screenshot();
    };
    const original = await capture();
    const bounds = (await control.boundingBox())!;
    const x = bounds.x + bounds.width * 0.25;
    const y = bounds.y + bounds.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 35, y + 15, { steps: 8 });
    await page.mouse.up();
    expect((await capture()).equals(original)).toBe(false);
    await control.focus();
    await page.keyboard.press('Home');
    expect((await capture()).equals(original)).toBe(true);
    await control.focus();
    await page.keyboard.press('ArrowRight');
    expect((await capture()).equals(original)).toBe(false);
    await control.focus();
    await page.keyboard.press('Home');
  }
  await expect(page.locator(`${protein} [data-zoom]`)).toHaveAttribute(
    'data-zoom',
    'locked'
  );
  const bounds = (await page.locator(`${protein} canvas`).boundingBox())!;
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  );
  const scroll = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 180);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(scroll);
  expect(errors).toEqual([]);
});

test('models and labels fit phone, tablet, and Retina desktop viewports', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStudy(page);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.locator(study).scrollIntoViewIfNeeded();
    await expect(page.locator(`${study} figcaption`)).toBeVisible();
    const fitting = await page.locator(study).evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return Array.from(element.querySelectorAll('canvas')).every((canvas) => {
        const bounds = canvas.getBoundingClientRect();
        const parent = canvas.parentElement!.getBoundingClientRect();
        return (
          Math.abs(bounds.width - parent.width) < 1 &&
          Math.abs(bounds.height - parent.height) < 1 &&
          bounds.left >= rect.left - 1 &&
          bounds.right <= rect.right + 1
        );
      });
    });
    expect(fitting).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  }
});

test('anatomy rendering stops offscreen, in hidden tabs, and with reduced motion', async ({
  page,
}) => {
  await openStudy(page);
  const frames = () => page.locator(anatomy).getAttribute('data-render-count');
  const moving = await frames();
  await expect.poll(frames).not.toBe(moving);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await frames();
  await page.waitForTimeout(250);
  expect(await frames()).toBe(hidden);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(frames).not.toBe(hidden);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  const offscreen = await frames();
  await page.waitForTimeout(250);
  expect(await frames()).toBe(offscreen);
  await page.locator(study).scrollIntoViewIfNeeded();
  await expect.poll(frames).not.toBe(offscreen);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const still = await frames();
  await page.waitForTimeout(250);
  expect(await frames()).toBe(still);
  await page
    .getByRole('link', { name: 'Contact', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.locator(study)).toHaveCount(0);
});

test('WebGL context loss restores both rendered illustrations', async ({
  page,
}) => {
  await openStudy(page);
  for (const selector of [`${protein} canvas`, `${anatomy} canvas`]) {
    await page
      .locator(selector)
      .evaluate((canvas) =>
        canvas.dispatchEvent(
          new Event('webglcontextlost', { bubbles: true, cancelable: true })
        )
      );
  }
  await expect(page.locator(protein)).toHaveAttribute('data-viewer', 'poster');
  await expect(page.locator(`${study} [data-ready]`)).toHaveAttribute(
    'data-ready',
    'false'
  );
  await expect(page.locator(`${study} [data-ready] > img`)).toHaveCSS(
    'opacity',
    '1'
  );
  await expect(page.locator(study)).toContainText(
    'From molecular structure to a human life'
  );
  await expect(page.locator(`${anatomy} canvas`)).toHaveCount(0);
});

test('without JavaScript the illustrations, labels, and structure credit remain available', async ({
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
  await page.locator(study).scrollIntoViewIfNeeded();
  await expect(page.locator(`${study} img`)).toHaveCount(2);
  for (const image of await page.locator(`${study} img`).all()) {
    await expect
      .poll(() =>
        image.evaluate(
          (el: HTMLImageElement) => el.complete && el.naturalWidth > 0
        )
      )
      .toBe(true);
  }
  await expect(page.locator(`${study} figcaption`)).toContainText(
    'Pyruvate kinase'
  );
  await expect(page.locator(`${study} figcaption`)).toContainText(
    'Red blood cells'
  );
  await expect(page.locator(`${study} a`)).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2VGB'
  );
  await expect(page.locator(`${study} canvas`)).toHaveCount(0);
  await context.close();
});
