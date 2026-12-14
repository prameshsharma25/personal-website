import { test, expect, type Page, type Locator } from '@playwright/test';

async function view(model: Locator) {
  return model
    .locator('canvas')
    .evaluate((element) =>
      (
        element as HTMLCanvasElement & {
          _3dmol_viewer: { getView: () => number[] };
        }
      )._3dmol_viewer.getView()
    );
}

async function drag(page: Page, model: Locator) {
  await model.scrollIntoViewIfNeeded();
  const box = (await model.boundingBox())!;
  const before = await view(model);
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.6, {
    steps: 12,
  });
  await page.mouse.up();
  await expect
    .poll(async () => (await view(model)).slice(4))
    .not.toEqual(before.slice(4));
}

async function wheelZoom(page: Page, model: Locator) {
  const before = await view(model);
  const box = (await model.boundingBox())!;
  const scrollBefore = await page.evaluate(() => scrollY);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await view(model))[3]).not.toBe(before[3]);
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

for (const lesson of ['fold-switching', 'protein-folding']) {
  test(`${lesson}: drag, zoom, highlight, reset, and keyboard controls work together`, async ({
    page,
  }) => {
    await page.goto(`/biology/${lesson}`);
    const first = lesson === 'fold-switching';
    if (first)
      await page
        .getByRole('button', { name: 'Compare both', exact: true })
        .click();
    else
      await page
        .getByRole('list', { name: 'Folding interactions' })
        .getByRole('button', { name: 'Hydrogen bonds' })
        .click();
    const model = first
      ? page.locator('[data-molecule="rfahAlpha"]')
      : page.locator('[data-viewer]');
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-viewer', 'ready');
    const baseline = await view(model);
    const beta = first
      ? await view(page.locator('[data-molecule="rfahBeta"]'))
      : null;
    await drag(page, model);
    if (beta)
      expect(await view(page.locator('[data-molecule="rfahBeta"]'))).toEqual(
        beta
      );
    await wheelZoom(page, model);
    const manipulated = await view(model);
    await page
      .getByRole('button', {
        name: first ? 'Show the same piece' : 'Show contact guide',
        exact: true,
      })
      .click();
    expect(await view(model)).toEqual(manipulated);
    await page
      .getByRole('button', { name: 'Turn right', exact: false })
      .click();
    expect((await view(model))[3]).toBe(manipulated[3]);
    await page.getByRole('button', { name: 'Reset view', exact: true }).click();
    await expect.poll(() => view(model)).toEqual(baseline);

    // Reset must work after a drag even if the button rotation state is already zero.
    await drag(page, model);
    await page.getByRole('button', { name: 'Reset view', exact: true }).click();
    await expect.poll(() => view(model)).toEqual(baseline);
    const focusTarget = model.locator('[tabindex="0"]');
    await focusTarget.focus();
    await page.keyboard.press('ArrowUp');
    await expect
      .poll(async () => (await view(model)).slice(4))
      .not.toEqual(baseline.slice(4));
    await page.keyboard.press('+');
    await expect.poll(async () => (await view(model))[3]).not.toBe(baseline[3]);
    await page.keyboard.press('Home');
    await expect.poll(() => view(model)).toEqual(baseline);
  });
}

test('All Resources protein previews respond directly', async ({ page }) => {
  await page.goto('/resources');
  for (const selector of [
    '[data-amino-scene="chain"]',
    '[data-molecule="rfahAlpha"]',
    '[data-molecule="rfahBeta"]',
    '[data-topic="disulfide"]',
  ]) {
    const model = page.locator(selector);
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-viewer', 'ready');
    await drag(page, model);
    await wheelZoom(page, model);
  }
});

test('Research proteins support dragging and pause automatic rotation on interaction', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/experience');
  const project = page.locator('#project-bri');
  await project.getByRole('button', { name: /Encode Geometry/ }).click();
  const model = project.locator('[data-molecule="rfahAlpha"]');
  await model.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  await drag(page, model);
  await project.getByRole('button', { name: /^Play / }).click();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await drag(page, model);
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await expect(project).toHaveAttribute('data-running', 'false');
});

test('The paper preview holds its scene while a protein is being explored', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools');
  const preview = page.getByRole('figure', { name: 'Paper To Structure Preview' });
  await preview.scrollIntoViewIfNeeded();
  const model = preview.locator('[data-conformation][data-revealed="true"] [data-molecule]');
  await expect(model).toBeVisible({ timeout: 15000 });
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  await drag(page, model);
  await expect(preview).toHaveAttribute('data-scanning', 'false');
  await expect(model).toBeVisible();
  await preview.getByRole('button', { name: 'Resume preview' }).click();
  await expect(preview).toHaveAttribute('data-scanning', 'true');
  await page.setViewportSize({ width: 320, height: 844 });
  await preview.scrollIntoViewIfNeeded();
  await preview.getByRole('button', { name: 'Pause preview' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test.describe('Touch gestures', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  for (const lesson of ['amino-acids', 'fold-switching', 'protein-folding']) {
    test(`${lesson}: one finger rotates and two fingers zoom`, async ({
      page,
    }) => {
      await page.goto(`/biology/${lesson}`);
      if (lesson === 'fold-switching')
        await page
          .getByRole('button', { name: 'One shape', exact: true })
          .click();
      const model = page.locator('[data-viewer]');
      await model.scrollIntoViewIfNeeded();
      await expect(model).toHaveAttribute('data-viewer', 'ready');
      const box = (await model.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const cdp = await page.context().newCDPSession(page);
      const before = await view(model);
      const scrollBefore = await page.evaluate(() => scrollY);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: x - 50, y, id: 1 }],
      });
      for (let i = 1; i <= 6; i++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x - 50 + 15 * i, y: y + 4 * i, id: 1 }],
        });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await expect
        .poll(async () => (await view(model)).slice(4))
        .not.toEqual(before.slice(4));
      const rotated = await view(model);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: x - 30, y, id: 1 },
          { x: x + 30, y, id: 2 },
        ],
      });
      for (let i = 1; i <= 6; i++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: x - 30 - 7 * i, y, id: 1 },
            { x: x + 30 + 7 * i, y, id: 2 },
          ],
        });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await expect
        .poll(async () => (await view(model))[3])
        .not.toBe(rotated[3]);
      expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
      await cdp.detach();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(390);
    });
  }
});
