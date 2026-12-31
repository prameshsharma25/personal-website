import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

test('research portrait fits every viewport, rotates directly, and leaves scrolling to the page', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/vendor/3dmol/3Dmol-3.0.0.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        readFileSync('public/vendor/3dmol/3Dmol-3.0.0.min.js', 'utf8') +
        `
;(() => {
  const create = window.$3Dmol.createViewer;
  window.$3Dmol = { ...window.$3Dmol, createViewer: (...args) => {
    const scene = create(...args);
    if (args[0].closest('[data-research-protein]')) window.researchProteinScene = scene;
    return scene;
  }};
})();`,
    })
  );
  await page.goto('/experience');
  const portrait = page.locator('[data-research-protein]');
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait.locator('[data-molecule]')).toHaveAttribute(
    'data-viewer',
    'ready'
  );
  await expect(portrait.locator('[data-molecule]')).toHaveAttribute(
    'data-spinning',
    'false'
  );
  await expect(portrait.getByRole('link')).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/1LYZ'
  );
  const controls = portrait.getByRole('group');
  await expect(controls).toHaveAttribute('data-zoom', 'locked');

  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await portrait.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const scene = (window as any).researchProteinScene;
          const box = document
            .querySelector('[data-research-protein] canvas')!
            .getBoundingClientRect();
          return scene
            .modelToScreen(scene.selectedAtoms({ atom: 'CA' }))
            .every((point: any) => {
              const x = point.x - box.left - scrollX;
              const y = point.y - box.top - scrollY;
              return x > 8 && x < box.width - 8 && y > 8 && y < box.height - 8;
            });
        })
      )
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    if (width === 1440 || width === 390)
      await portrait.screenshot({
        path: test.info().outputPath(`research-protein-${width}.png`),
      });
  }

  const getView = () =>
    page.evaluate(() => (window as any).researchProteinScene.getView());
  const initial = await getView();
  const box = (await controls.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 50,
    box.y + box.height / 2 + 25,
    {
      steps: 8,
    }
  );
  await page.mouse.up();
  expect(await getView()).not.toEqual(initial);
  await controls.press('Home');
  expect(await getView()).toEqual(initial);
  await controls.press('ArrowLeft');
  expect(await getView()).not.toEqual(initial);
  const rotated = await getView();
  const scrollBefore = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 180);
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThan(scrollBefore);
  expect(await getView()).toEqual(rotated);
  expect(errors).toEqual([]);
});

test('research portrait keeps its blue protein poster when 3D loading fails', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/experience');
  const portrait = page.locator('[data-research-protein]');
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait.getByText('Experimental structure')).toBeVisible();
  await expect(portrait.getByText('Drag to rotate')).toHaveCount(0);
  await expect(portrait.locator('img')).toBeVisible();
  await expect
    .poll(() =>
      portrait
        .locator('img')
        .evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
        )
    )
    .toBe(true);
  await expect(portrait.locator('canvas')).toHaveCount(0);
});
