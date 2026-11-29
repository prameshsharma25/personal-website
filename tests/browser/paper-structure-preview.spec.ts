import { test, expect, type Page } from '@playwright/test';

const preview = (page: Page) =>
  page.getByRole('figure', { name: 'Paper To Structure Preview' });
const beamPosition = (page: Page) =>
  preview(page).locator('[data-scan-beam]').getAttribute('transform');

test('the page scan reveals real RfaH conformations in order and resumes without resetting', async ({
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
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect(frame.locator('[data-viewer="ready"]')).toHaveCount(2);
  await expect(frame).toHaveAttribute('data-phase', '1');
  await expect(frame.locator('[data-conformation="2OUG"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.locator('[data-conformation="2LCL"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect(frame.locator('[data-molecule="rfahAlpha"]')).toHaveAttribute(
    'data-spinning',
    'true'
  );
  await expect(frame.locator('[data-molecule="rfahBeta"]')).toHaveAttribute(
    'data-spinning',
    'false'
  );

  await frame.getByRole('button', { name: 'Pause Animation' }).click();
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const paused = await beamPosition(page);
  const phase = await frame.getAttribute('data-phase');
  await page.waitForTimeout(600);
  expect(await beamPosition(page)).toBe(paused);
  await expect(frame).toHaveAttribute('data-phase', phase!);
  for (const model of ['rfahAlpha', 'rfahBeta'])
    await expect(frame.locator(`[data-molecule="${model}"]`)).toHaveAttribute(
      'data-spinning',
      'false'
    );
  await frame.getByRole('button', { name: 'Resume Animation' }).click();
  await expect.poll(() => beamPosition(page)).not.toBe(paused);
  await expect(frame).toHaveAttribute('data-phase', '2', { timeout: 6000 });
  await expect(frame.locator('[data-conformation="2LCL"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.getByRole('link', { name: /PDB 2OUG/ })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2OUG'
  );
  await expect(frame.getByRole('link', { name: /PDB 2LCL/ })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2LCL'
  );
  expect(coordinates.some((url) => url.endsWith('/2OUG-CTD.pdb'))).toBe(true);
  expect(coordinates.some((url) => url.endsWith('/2LCL-CTD.pdb'))).toBe(true);
  await expect(frame.getByText('RfaH · Crystal Structure')).toHaveCount(0);
  await expect(frame.getByText(/2.10 Å/)).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-phase', '0', { timeout: 6000 });
  expect(errors).toEqual([]);
});

test('scanning and rotation stop offscreen, in a hidden tab and for reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools');
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect(frame).toHaveAttribute('data-phase', '1');
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const away = await beamPosition(page);
  await page.waitForTimeout(300);
  expect(await beamPosition(page)).toBe(away);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect.poll(() => beamPosition(page)).not.toBe(away);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const hidden = await beamPosition(page);
  await page.waitForTimeout(300);
  expect(await beamPosition(page)).toBe(hidden);
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  await expect(frame).toHaveAttribute('data-phase', '2');
  await expect(
    frame.getByRole('button', { name: 'Animation Paused' })
  ).toBeDisabled();
  for (const model of ['rfahAlpha', 'rfahBeta'])
    await expect(frame.locator(`[data-molecule="${model}"]`)).toHaveAttribute(
      'data-spinning',
      'false'
    );
});

test('both real conformations and source links fit mobile and desktop without the old caption', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools');
  const frame = preview(page);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.locator('[data-viewer="ready"]')).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    ).toBe(true);
    for (const pdb of ['2OUG', '2LCL']) {
      await expect(
        frame.getByRole('link', { name: new RegExp(`PDB ${pdb}`) })
      ).toBeVisible();
      const tile = frame.locator(`[data-conformation="${pdb}"]`);
      expect(
        await tile.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
      ).toBe(true);
    }
    await frame.screenshot({ path: `.local/paper-scan-${width}.png` });
  }
});

test('the coordinate posters remain available without WebGL or JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools');
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame.locator('[data-viewer="poster"]')).toHaveCount(2);
  for (const image of await frame.locator('img').all()) {
    await expect(image).toBeVisible();
    expect(
      await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)
    ).toBeGreaterThan(0);
  }
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const nojs = await context.newPage();
    await nojs.goto('/tools');
    for (const image of await preview(nojs).locator('img').all()) {
      await expect(image).toBeVisible();
      expect(
        await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)
      ).toBeGreaterThan(0);
    }
    await expect(preview(nojs).getByRole('link')).toHaveCount(2);
  } finally {
    await context.close();
  }
});
