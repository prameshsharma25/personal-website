import { test, expect } from '@playwright/test';

const proteins = '[data-background-protein]';

test('About renders rotating 3D ribbons, pauses offscreen, and survives context loss', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/experience');
  const models = page.locator(proteins);
  await expect(models).toHaveCount(2);
  for (const model of await models.all()) {
    await expect(model).toHaveAttribute('data-viewer', 'ready');
    await expect(model).toHaveAttribute('data-spinning', 'true');
  }
  const canvas = models.first().locator('canvas');
  const initial = await canvas.evaluate((element: HTMLCanvasElement) =>
    element.toDataURL()
  );
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement, previous) =>
          element.toDataURL() !== previous,
        initial
      )
    )
    .toBe(true);
  await expect(models.locator('[tabindex]')).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath('about-3d-desktop.png'),
    animations: 'disabled',
  });

  await page
    .getByRole('navigation', { name: 'About Page Sections' })
    .getByRole('link', { name: 'Papers', exact: true })
    .click();
  for (const model of await models.all())
    await expect(model).toHaveAttribute('data-spinning', 'false');
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  });
  await expect(models.first()).toHaveAttribute('data-spinning', 'true');
  await canvas.dispatchEvent('webglcontextlost', { cancelable: true });
  await expect(models.first()).toHaveAttribute('data-viewer', 'poster');
  await expect(models.first().locator('img')).toBeVisible();
  await expect(models.first()).toHaveAttribute('data-spinning', 'false');

  await page
    .getByRole('link', { name: 'Contact', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.locator(proteins)).toHaveCount(0);
});

test('mobile and reduced-motion backgrounds show blue 3D posters without loading WebGL', async ({
  page,
}) => {
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/3dmol|1EMA\.pdb|4HHB\.pdb/.test(request.url()))
      modelRequests.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto('/experience');
  const models = page.locator(proteins);
  for (const model of await models.all()) {
    await expect(model.locator('img')).toBeVisible();
    await expect
      .poll(() =>
        model
          .locator('img')
          .evaluate(
            (image: HTMLImageElement) =>
              image.complete && image.naturalWidth > 0
          )
      )
      .toBe(true);
    await expect(model.locator('img')).toHaveAttribute(
      'src',
      /about-(gfp|hemoglobin)\.webp/
    );
  }
  await page.screenshot({
    path: test.info().outputPath('about-3d-mobile.png'),
    animations: 'disabled',
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1100 });
    await expect(models.locator('canvas')).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  }
  expect(modelRequests).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(models.first()).toHaveAttribute('data-viewer', 'ready');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(models.locator('canvas')).toHaveCount(0);
  await expect(models.first().locator('img')).toBeVisible();
});

test('3D background falls back to shaded proteins if the renderer is unavailable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/experience');
  for (const model of await page.locator(proteins).all()) {
    await expect(model).toHaveAttribute('data-viewer', 'poster');
    await expect(model.locator('img')).toBeVisible();
  }
  await page
    .getByRole('navigation', { name: 'About Page Sections' })
    .getByRole('link', { name: 'Research', exact: true })
    .click();
  await expect(page).toHaveURL(/#research$/);
  expect(errors).toEqual([]);
});
