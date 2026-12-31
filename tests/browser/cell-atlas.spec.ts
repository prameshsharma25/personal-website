import { expect, test } from '@playwright/test';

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

test('Cell Atlas loads its styles and mounts the interactive viewer', async ({
  page,
}) => {
  const stylesheet = await page.request.get(
    '/cell-atlas/assets/cell-atlas.css'
  );
  expect(stylesheet.status()).toBe(200);

  await page.goto('/tools/cell-atlas');
  await expect(
    page.locator('iframe[src="/cell-atlas/index.html"]')
  ).toHaveCount(0);
  const atlas = page.locator('.atlasApp');

  await expect(atlas).toHaveCSS('color', 'rgb(38, 72, 88)');
  await expect(atlas).toHaveCSS('background-color', 'rgb(255, 247, 237)');
  await expect(
    page.getByRole('region', { name: 'Explore The Cell' })
  ).toHaveCount(0);
  await expect(atlas.locator('.organelle-item')).toHaveCount(13);
  await expect(atlas.locator('#three-canvas canvas')).toHaveCount(1);
  await expect(atlas.locator('#loading-cover')).toHaveClass(/hidden/, {
    timeout: 5000,
  });
  await atlas.getByRole('button', { name: 'Mitochondrion 06' }).click();
  await expect(atlas.locator('#detail-title')).toHaveText('Mitochondrion');
});

test('Tools page renders the Cell Atlas preview as a live 3D canvas', async ({
  page,
}) => {
  await page.goto('/tools');

  const stage = page.getByTestId('cell-atlas-3d-stage');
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
  const expectSymbolColors = async (colors: string[]) => {
    const iconColors = await guide
      .locator('[data-symbol] > span:first-child')
      .evaluateAll((symbols) =>
        symbols.map((symbol) => getComputedStyle(symbol).color)
      );
    expect(iconColors).toEqual(colors);
  };
  const expectLabelColors = async (colors: string[]) => {
    const labelColors = await guide
      .locator('[data-symbol] [class*="cardTitle__"]')
      .evaluateAll((labels) =>
        labels.map((label) => getComputedStyle(label).color)
      );
    expect(labelColors).toEqual(colors);
  };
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
  await expectSymbolColors([
    'rgb(255, 198, 124)',
    'rgb(40, 124, 112)',
    'rgb(119, 83, 176)',
  ]);
  await expectLabelColors([
    'rgb(255, 198, 124)',
    'rgb(40, 124, 112)',
    'rgb(119, 83, 176)',
  ]);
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
  await expectSymbolColors([
    'rgb(157, 97, 22)',
    'rgb(131, 239, 198)',
    'rgb(119, 83, 176)',
  ]);
  await expectLabelColors([
    'rgb(157, 97, 22)',
    'rgb(131, 239, 198)',
    'rgb(119, 83, 176)',
  ]);
  await expectDetailTitleColor('rgb(131, 239, 198)');
  await expect(detail).toContainText(
    'Rotate and zoom the model to inspect structures'
  );
  await expect(stage).toHaveAttribute('data-preview-step', 'navigation');
  await expectCalloutTarget('membrane', 'Membrane');
  await expectBottomSpacing();
  await functionCard.click();
  await expect(functionCard).toHaveAttribute('aria-pressed', 'true');
  await expectSymbolColors([
    'rgb(157, 97, 22)',
    'rgb(40, 124, 112)',
    'rgb(198, 175, 255)',
  ]);
  await expectLabelColors([
    'rgb(157, 97, 22)',
    'rgb(40, 124, 112)',
    'rgb(198, 175, 255)',
  ]);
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
  await expect(preview.getByRole('status')).toContainText('needs WebGL');
  await preview.getByRole('button', { name: 'Cell Functions', exact: true }).click();
  await expect(preview.locator('#cell-atlas-guide-detail')).toContainText('Common Cell Functions');

  await page.goto('/cell-atlas/index.html');
  await expect(page.getByRole('status')).toContainText('couldn’t start');
  await page.getByRole('link', { name: 'Explore biology lessons' }).click();
  await expect(page).toHaveURL(/\/resources$/);
  expect(errors).toEqual([]);
});
