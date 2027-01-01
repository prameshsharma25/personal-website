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

test('Cell Atlas opens directly into 3D, updates details, and renders only on interaction', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools/cell-atlas');
  const atlas = page.locator('[data-atlas-state]');
  const stage = page.getByTestId('cell-atlas-stage');
  await expect(atlas.locator('details')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Explore in 3D/ })).toHaveCount(
    0
  );
  await expect(page.getByText('3D schematic', { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Explore the structures' })
  ).toHaveCount(0);
  await expect(atlas.locator('iframe')).toHaveCount(0);
  await expect(atlas).toHaveAttribute('data-atlas-state', 'ready');
  await expect(stage.locator('canvas')).toHaveCount(1);
  await stage.scrollIntoViewIfNeeded();
  const modelBox = (await stage.boundingBox())!;
  const panelBox = (await page
    .locator('article[aria-labelledby="cell-detail-title"]')
    .boundingBox())!;
  expect(panelBox.x).toBeGreaterThan(modelBox.x + modelBox.width);
  // Hit-test actual model geometry, rather than selecting from the fallback menu.
  for (const [x, y] of [
    [0.4, 0.65],
    [0.65, 0.55],
    [0.35, 0.4],
    [0.55, 0.7],
  ]) {
    await page.mouse.click(
      modelBox.x + modelBox.width * x,
      modelBox.y + modelBox.height * y
    );
    await page.waitForTimeout(80);
    if ((await page.locator('#cell-detail-title').innerText()) !== 'Nucleus')
      break;
  }
  await expect(page.locator('#cell-detail-title')).not.toHaveText('Nucleus');
  await page.getByLabel('Explore a structure').selectOption('mitochondrion');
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

for (const profile of [
  { name: 'Retina desktop', width: 1440, height: 1000, density: 2 },
  { name: 'high-density phone', width: 390, height: 844, density: 3 },
]) {
  test(`Cell Atlas canvas and labels share the viewer frame on ${profile.name}`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: profile.width, height: profile.height },
      deviceScaleFactor: profile.density,
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === new URL(baseURL!).origin
          ? route.continue()
          : route.abort()
      );
      await page.goto('/tools/cell-atlas');
      const stage = page.getByTestId('cell-atlas-stage');
      await stage.scrollIntoViewIfNeeded();
      await expect(page.locator('[data-atlas-state]')).toHaveAttribute(
        'data-atlas-state',
        'ready'
      );
      const expectAlignedLayers = async () => {
        await expect
          .poll(() =>
            stage.evaluate((mount) => {
              const canvas = mount.querySelector('canvas')!;
              const labels = mount.querySelector(':scope > div')!;
              const frame = mount.getBoundingClientRect();
              const layers = [
                canvas.getBoundingClientRect(),
                labels.getBoundingClientRect(),
              ];
              return Math.max(
                ...layers.flatMap((layer) => [
                  Math.abs(layer.x - frame.x),
                  Math.abs(layer.y - frame.y),
                  Math.abs(layer.width - frame.width),
                  Math.abs(layer.height - frame.height),
                ])
              );
            })
          )
          .toBeLessThan(1);
      };
      await expectAlignedLayers();
      for (const width of [profile.width - 100, profile.width]) {
        await page.setViewportSize({ width, height: profile.height });
        await expectAlignedLayers();
      }
      await stage.focus();
      await page.keyboard.press('+');
      await page.keyboard.press('ArrowRight');
      await page
        .getByRole('button', { name: 'Reset view', exact: true })
        .click();
      await expectAlignedLayers();
      const resolution = await stage
        .locator('canvas')
        .evaluate((canvas: HTMLCanvasElement) => ({
          bufferWidth: canvas.width,
          layoutWidth: canvas.clientWidth,
        }));
      if (profile.width > 700) {
        expect(resolution.bufferWidth).toBeGreaterThan(resolution.layoutWidth);
        expect(resolution.bufferWidth).toBeLessThanOrEqual(
          Math.ceil(resolution.layoutWidth * 1.5)
        );
      } else {
        expect(resolution.bufferWidth).toBe(resolution.layoutWidth);
      }
    } finally {
      await context.close();
    }
  });
}

test('Cell Atlas retains readable details without JavaScript and redirects its old URLs', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL + '/tools/cell-atlas', {
    waitUntil: 'domcontentloaded',
  });
  await expect(
    page.getByRole('heading', { name: 'Nucleus', exact: true })
  ).toBeVisible();
  // Text locators omit <noscript> content even when JavaScript is disabled.
  const fallback = page.locator('noscript p');
  await expect(fallback).toHaveText(
    'Enable JavaScript to explore the 3D cell.'
  );
  await expect(fallback).toBeVisible();
  await expect(page.locator('[data-atlas-state] [data-loading]')).toBeHidden();
  await expect(page.getByLabel('Explore a structure')).toBeDisabled();
  await expect(page.locator('[data-atlas-state] details')).toHaveCount(0);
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

test('Cell Atlas preview stays forward-facing and suspends motion when it is not being viewed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools');
  const card = page.locator('[data-tool="cell-atlas"]');
  const stage = page.getByTestId('cell-atlas-3d-stage');
  const line = card.getByTestId('cell-atlas-callout-line');
  await stage.scrollIntoViewIfNeeded();
  await expect(stage).toHaveAttribute('data-render-count', /\d+/);

  const targets: Record<string, number> = {};
  for (const [step, label] of [
    ['anatomy', 'Cell Anatomy'],
    ['navigation', '3D Navigation'],
    ['function', 'Cell Functions'],
  ]) {
    await card.getByRole('button', { name: label, exact: true }).click();
    await stage.scrollIntoViewIfNeeded();
    await expect(stage).toHaveAttribute('data-preview-step', step);
    const before = await stage.getAttribute('data-render-count');
    await expect
      .poll(() => stage.getAttribute('data-render-count'))
      .not.toBe(before);
    for (let frame = 0; frame < 5; frame++) {
      expect(
        Math.abs(Number(await stage.getAttribute('data-view-yaw')))
      ).toBeLessThan(Math.PI / 10);
      await page.waitForTimeout(100);
    }
    const width = (await stage.boundingBox())!.width;
    targets[step] = Number(await line.getAttribute('x2')) / width;
  }
  // The Golgi must remain visibly left of the nucleus; the membrane sits right.
  expect(targets.function).toBeLessThan(targets.anatomy - 0.1);
  expect(targets.navigation).toBeGreaterThan(targets.anatomy + 0.15);

  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  });
  await expect(stage).not.toBeInViewport();
  await page.waitForTimeout(150);
  const offscreenFrames = await stage.getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await stage.getAttribute('data-render-count')).toBe(offscreenFrames);
  await stage.scrollIntoViewIfNeeded();
  await expect
    .poll(() => stage.getAttribute('data-render-count'))
    .not.toBe(offscreenFrames);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenFrames = await stage.getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await stage.getAttribute('data-render-count')).toBe(hiddenFrames);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect
    .poll(() => stage.getAttribute('data-render-count'))
    .not.toBe(hiddenFrames);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const stillFrames = await stage.getAttribute('data-render-count');
  await page.waitForTimeout(250);
  expect(await stage.getAttribute('data-render-count')).toBe(stillFrames);
  await card.getByRole('button', { name: 'Cell Anatomy', exact: true }).click();
  await expect(stage).toHaveAttribute('data-preview-step', 'anatomy');
  expect(Number(await stage.getAttribute('data-render-count'))).toBeGreaterThan(
    Number(stillFrames)
  );
  expect(errors).toEqual([]);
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
  const expectDetailPalette = async () => {
    await expect(detail).toHaveCSS('background-color', 'rgb(255, 247, 237)');
    await expect(detail.locator('h3')).toHaveCSS('color', 'rgb(23, 75, 131)');
    await expect(detail.locator('h3')).toHaveCount(1);
    await expect(detail.locator('p')).toHaveCount(1);
    await expect(detail.locator('a, ul, small, span')).toHaveCount(0);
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
  await expectDetailPalette();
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
  await expectDetailPalette();
  await expect(detail).toContainText(
    'Rotate and select the model to inspect structures'
  );
  await expect(stage).toHaveAttribute('data-preview-step', 'navigation');
  await expectCalloutTarget('membrane', 'Membrane');
  await expectBottomSpacing();
  await functionCard.click();
  await expect(functionCard).toHaveAttribute('aria-pressed', 'true');
  await expectDetailPalette();
  await expect(detail.locator('h3')).toHaveText('Common Cell Functions');
  await expect(detail.locator('p')).toContainText(
    'convert nutrients into usable energy, produce proteins, and transport materials'
  );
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
  await page.getByLabel('Explore a structure').selectOption('mitochondrion');
  await expect(page.locator('#cell-detail-title')).toHaveText('Mitochondrion');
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
  await expect(page.getByRole('status')).toContainText('couldn’t start');
  expect(errors).toEqual([]);
});

test('Cell Atlas wheel and keyboard zoom change the model while page scrolling works outside it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools/cell-atlas');
  await expect(page.locator('[data-atlas-state]')).toHaveAttribute(
    'data-atlas-state',
    'ready'
  );
  const stage = page.getByTestId('cell-atlas-stage');
  await stage.scrollIntoViewIfNeeded();
  const canvas = stage.locator('canvas');
  const original = await canvas.screenshot();
  const box = (await canvas.boundingBox())!;
  const pageY = await page.evaluate(() => scrollY);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  const frames = await stage.getAttribute('data-render-count');
  await page.mouse.wheel(0, -240);
  await expect
    .poll(() => stage.getAttribute('data-render-count'))
    .not.toBe(frames);
  const zoomed = await canvas.screenshot();
  expect(zoomed).not.toEqual(original);
  expect(await page.evaluate(() => scrollY)).toBe(pageY);
  await stage.focus();
  await page.keyboard.press('-');
  expect(await canvas.screenshot()).not.toEqual(zoomed);
  await page.keyboard.press('Home');
  await page.mouse.move(5, 500);
  await page.mouse.wheel(0, 220);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(pageY);
});

test.describe('Cell Atlas touch controls', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  test('pinching zooms without selecting a structure', async ({ page }) => {
    await page.goto('/tools/cell-atlas');
    await expect(page.locator('[data-atlas-state]')).toHaveAttribute(
      'data-atlas-state',
      'ready'
    );
    const stage = page.getByTestId('cell-atlas-stage');
    await stage.scrollIntoViewIfNeeded();
    const canvas = stage.locator('canvas');
    const before = await canvas.screenshot();
    const box = (await canvas.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: x - 35, y, id: 1 },
        { x: x + 35, y, id: 2 },
      ],
    });
    for (let i = 1; i <= 6; i++)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: x - 35 - i * 7, y, id: 1 },
          { x: x + 35 + i * 7, y, id: 2 },
        ],
      });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();
    expect(await canvas.screenshot()).not.toEqual(before);
    await expect(page.locator('#cell-detail-title')).toHaveText('Nucleus');
    expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  });
});
