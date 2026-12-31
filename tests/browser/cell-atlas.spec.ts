import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

test('Cell Atlas is indexable and discoverable in the sitemap', async ({
  page,
  request,
}) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain(
    '<loc>https://prameshsharma.com/tools/cell-atlas</loc>'
  );

  await page.goto('/tools/cell-atlas');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://prameshsharma.com/tools/cell-atlas'
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'index, follow, max-image-preview:large'
  );
});

test('Cell Atlas is a native page with lazy 3D, readable structures, and idle rendering', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools/cell-atlas');
  const atlas = page.locator('[data-atlas-state]');
  const stage = page.getByTestId('cell-atlas-stage');
  await expect(atlas).toHaveAttribute('data-atlas-state', 'idle');
  await expect(stage.locator('canvas')).toHaveCount(0);
  await expect(atlas.locator('details')).toHaveCount(13);
  await expect(atlas.locator('iframe')).toHaveCount(0);
  await page.getByRole('button', { name: /Explore in 3D/ }).click();
  await expect(atlas).toHaveAttribute('data-atlas-state', 'ready');
  await expect(stage.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: /Mitochondrion/ }).click();
  await expect(page.locator('#cell-detail-title')).toHaveText('Mitochondrion');
  await stage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(750); // Allow the camera transition to settle.
  const frames = await stage.getAttribute('data-render-count');
  await page.waitForTimeout(500);
  expect(await stage.getAttribute('data-render-count')).toBe(frames);
  await stage.focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => stage.getAttribute('data-render-count'))
    .not.toBe(frames);
  const canvas = stage.locator('canvas');
  const before = await canvas.screenshot();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.45, {
    steps: 8,
  });
  await page.mouse.up();
  expect(await canvas.screenshot()).not.toEqual(before);
  expect(errors).toEqual([]);
});

test('Cell Atlas has readable organelles without JavaScript and redirects its old URLs', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL + '/tools/cell-atlas', {
    waitUntil: 'domcontentloaded',
  });
  await expect(
    page.getByRole('heading', { name: 'Explore the structures' })
  ).toBeVisible();
  await expect(page.locator('[data-atlas-state] details')).toHaveCount(13);
  await page
    .locator('[data-atlas-state] details')
    .first()
    .locator('summary')
    .click();
  await expect(
    page.locator('[data-atlas-state] details').first().locator('p').first()
  ).toBeVisible();
  await context.close();
  for (const path of ['/cell-atlas', '/cell-atlas/index.html']) {
    const result = await request.get(path, { maxRedirects: 0 });
    expect(result.status()).toBe(308);
    expect(result.headers().location).toBe('/tools/cell-atlas');
  }
});

test('Tools page renders the Cell Atlas preview as a live 3D canvas', async ({
  page,
}) => {
  await page.goto('/tools');

  const stage = page.getByTestId('cell-atlas-3d-stage');
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.locator('canvas')).toHaveCount(1);
});

test('Cell Atlas detail card remains visible at laptop widths', async ({
  page,
}) => {
  await page.goto('/tools');

  const previewCard = page.locator('[data-tool="cell-atlas"]');
  const visual = previewCard.locator('[class*="toolVisual__"]');
  const detail = previewCard.locator('#cell-atlas-guide-detail');
  await previewCard.getByRole('button', { name: /Cell Functions/ }).click();
  await expect(detail).toContainText('Common Cell Functions');

  for (const width of [768, 800, 801, 1024, 1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const [visualBounds, detailBounds] = await Promise.all([
      visual.boundingBox(),
      detail.boundingBox(),
    ]);
    expect(visualBounds && detailBounds).toBeTruthy();
    const bottomGap =
      visualBounds!.y +
      visualBounds!.height -
      (detailBounds!.y + detailBounds!.height);
    expect(
      bottomGap,
      `Cell Atlas detail card is clipped at ${width}px`
    ).toBeGreaterThanOrEqual(20);
  }
});

test('Cell Atlas steps use distinct symbols and update the 3D model on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools');

  const previewCard = page.locator('[data-tool="cell-atlas"]');
  const guide = previewCard.getByRole('region', {
    name: 'Explore The Cell',
  });
  await guide.scrollIntoViewIfNeeded();
  const anatomyCard = guide.getByRole('button', { name: /Cell Anatomy/ });
  const navigationCard = guide.getByRole('button', { name: /3D Navigation/ });
  const functionCard = guide.getByRole('button', { name: /Cell Functions/ });
  const detail = guide.locator('#cell-atlas-guide-detail');
  const callout = previewCard.getByTestId('cell-atlas-model-callout');
  const calloutText = callout.locator(
    '[data-testid="cell-atlas-callout-text"]'
  );
  const calloutLine = callout.getByTestId('cell-atlas-callout-line');
  const visual = previewCard.locator('[class*="toolVisual__"]');
  const stage = previewCard.getByTestId('cell-atlas-3d-stage');
  const expectDetailTitleColor = async (color: string) => {
    await expect(detail.locator('h3')).toHaveCSS('color', color);
  };
  const expectBottomSpacing = async () => {
    const visualBounds = await visual.boundingBox();
    const detailBounds = await detail.boundingBox();
    expect(visualBounds && detailBounds).toBeTruthy();
    expect(
      visualBounds!.y +
        visualBounds!.height -
        (detailBounds!.y + detailBounds!.height)
    ).toBeGreaterThanOrEqual(20);
  };
  const expectCalloutTarget = async (target: string, label: string) => {
    await expect(callout).toHaveAttribute('data-target', target);
    await expect(calloutLine).toHaveAttribute('data-target', target);
    await expect(calloutText).toHaveText(label);
    await expect(calloutText).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(calloutText).toHaveCSS('border-top-width', '0px');
    await expect(calloutText).toHaveCSS('box-shadow', 'none');
    const [lineEnd, stageBounds] = await Promise.all([
      calloutLine.evaluate((line) => ({
        x: Number(line.getAttribute('x2')),
        y: Number(line.getAttribute('y2')),
      })),
      stage.boundingBox(),
    ]);
    expect(stageBounds).not.toBeNull();
    expect(lineEnd.x).toBeGreaterThan(0);
    expect(lineEnd.x).toBeLessThan(stageBounds!.width);
    expect(lineEnd.y).toBeGreaterThan(0);
    expect(lineEnd.y).toBeLessThan(stageBounds!.height);
  };
  const atlasSymbols = await guide
    .getByRole('group', { name: 'Cell Atlas guide' })
    .getByRole('button')
    .evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLButtonElement).dataset.symbol)
    );
  const publicationSymbols = await page
    .getByRole('figure', { name: 'Paper To Structure Preview' })
    .getByRole('group', { name: 'Explore paper viewer capabilities' })
    .getByRole('button')
    .evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLButtonElement).dataset.symbol)
    );

  expect(atlasSymbols).toEqual(['cell', 'orbit', 'network']);
  expect(publicationSymbols).toEqual(['search', 'model', 'context']);
  expect(
    atlasSymbols.some((symbol) => publicationSymbols.includes(symbol))
  ).toBe(false);
  await expect(anatomyCard).toHaveAttribute('aria-pressed', 'true');
  await expectDetailTitleColor('rgb(255, 198, 124)');
  await expect(guide).toHaveCSS('background-image', /rgba\(233, 247, 239/);
  await expect(
    guide.getByRole('group', { name: 'Cell Atlas guide' }).getByRole('button')
  ).toHaveCount(3);
  await expect(anatomyCard).toHaveAccessibleName('Cell Anatomy');
  await expect(navigationCard).toHaveAccessibleName('3D Navigation');
  await expect(functionCard).toHaveAccessibleName('Cell Functions');
  await expect(guide.locator('button svg')).toHaveCount(3);
  await expect(stage.locator('canvas')).toHaveCount(1);
  await expect(stage).toHaveAttribute('data-preview-step', 'anatomy');
  await expectCalloutTarget('nucleus', 'Nucleus');
  await expect(detail).toContainText(
    'Select structures to view their locations and relationships'
  );
  await expectBottomSpacing();
  await navigationCard.click();
  await expect(navigationCard).toHaveAttribute('aria-pressed', 'true');
  await expectDetailTitleColor('rgb(131, 239, 198)');
  await expect(detail).toContainText(
    'Rotate and select the model to inspect structures'
  );
  await expect(stage).toHaveAttribute('data-preview-step', 'navigation');
  await expectCalloutTarget('membrane', 'Membrane');
  await expectBottomSpacing();
  await functionCard.click();
  await expect(functionCard).toHaveAttribute('aria-pressed', 'true');
  await expectDetailTitleColor('rgb(198, 175, 255)');
  await expect(detail.locator('h3')).toHaveText('Common Cell Functions');
  await expect(detail.locator('p')).toContainText(
    'convert nutrients into usable energy, produce proteins, and transport materials'
  );
  await expect(detail.locator('ul li')).toHaveText([
    'Energy production',
    'Protein production',
    'Material transport',
  ]);
  await expect(stage).toHaveAttribute('data-preview-step', 'function');
  await expectCalloutTarget('golgi', 'Golgi');
  await expectBottomSpacing();

  const widths = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});

test('Cell Atlas keeps its page usable when WebGL is unavailable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      kind: string,
      ...args: unknown[]
    ) {
      if (
        kind === 'webgl' ||
        kind === 'webgl2' ||
        kind === 'experimental-webgl'
      )
        return null;
      return Reflect.apply(original, this, [kind, ...args]);
    } as typeof original;
  });
  await page.goto('/tools/cell-atlas');
  await expect(
    page.getByRole('heading', { name: 'Explore The Animal Cell', exact: true })
  ).toBeVisible();
  await page.getByRole('button', { name: /Explore in 3D/ }).click();
  await expect(
    page.getByRole('status').filter({ hasText: '3D' })
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page
    .getByRole('navigation', { name: 'Main Navigation' })
    .getByRole('link', { name: 'Resources', exact: true })
    .click();
  await expect(page).toHaveURL(/\/resources$/);

  await page.goto('/tools');
  const preview = page.locator('[data-tool="cell-atlas"]');
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.getByRole('status')).toContainText('needs WebGL');
  await preview
    .getByRole('button', { name: 'Cell Functions', exact: true })
    .click();
  await expect(preview.locator('#cell-atlas-guide-detail')).toContainText(
    'Common Cell Functions'
  );

  await page.goto('/cell-atlas/index.html');
  await expect(page).toHaveURL(/\/tools\/cell-atlas$/);
  await page.getByRole('button', { name: /Explore in 3D/ }).click();
  await expect(page.getByRole('status')).toContainText('couldn’t start');
  expect(errors).toEqual([]);
});
