import { test, expect } from '@playwright/test';

test('the paper tool card renders the experimental 3D RfaH model and controls rotation', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const coordinates: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/structures/rfah/'))
      coordinates.push(request.url());
  });
  await page.goto('/tools');
  const preview = page.getByRole('figure', { name: 'RfaH Structure Preview' });
  await preview.scrollIntoViewIfNeeded();
  const model = preview.locator('[data-molecule="paperRfah"]');
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  await expect(model.locator('canvas')).toBeVisible();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  expect(coordinates.some((url) => url.endsWith('/2OUG-chainA.pdb'))).toBe(
    true
  );
  await expect(preview.getByRole('link', { name: 'PDB 2OUG' })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2OUG'
  );
  await preview.getByRole('button', { name: 'Pause Rotation' }).click();
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await preview.screenshot({ path: '.local/paper-structure-preview.png' });
  await preview.getByRole('button', { name: 'Resume Rotation' }).click();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await preview.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await expect(
    preview.getByRole('button', { name: 'Rotation Paused' })
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await preview.scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  ).toBe(true);
  await preview.screenshot({
    path: '.local/paper-structure-preview-mobile.png',
  });
  expect(errors).toEqual([]);
});

test('the real structure poster remains available without WebGL or JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools');
  const preview = page.getByRole('figure', { name: 'RfaH Structure Preview' });
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.locator('[data-viewer="poster"]')).toBeVisible();
  expect(
    await preview
      .locator('img')
      .evaluate((img) => (img as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0);
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const nojs = await context.newPage();
    await nojs.goto('/tools');
    const poster = nojs
      .getByRole('figure', { name: 'RfaH Structure Preview' })
      .locator('img');
    await expect(poster).toBeVisible();
    expect(
      await poster.evaluate((img) => (img as HTMLImageElement).naturalWidth)
    ).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
