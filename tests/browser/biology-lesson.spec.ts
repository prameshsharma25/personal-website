import { test, expect, type Locator } from '@playwright/test';

async function expectWholeMolecule(model: Locator) {
  const bounds = await model.locator('canvas').evaluate((element) => {
    const source = element as HTMLCanvasElement & {
      _3dmol_viewer: { render: () => void };
    };
    // Render and sample in the same frame, before WebGL clears its buffer.
    source._3dmol_viewer.render();
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    const context = copy.getContext('2d')!;
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data;
    let left = copy.width,
      right = -1,
      top = copy.height,
      bottom = -1;
    for (let y = 0; y < copy.height; y++) {
      for (let x = 0; x < copy.width; x++) {
        if (pixels[(y * copy.width + x) * 4 + 3] > 32) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    return { left, right, top, bottom, width: copy.width, height: copy.height };
  });
  expect(
    bounds.right,
    'The molecule should render visible pixels'
  ).toBeGreaterThan(bounds.left);
  expect(
    bounds.left,
    'The left edge should have breathing room'
  ).toBeGreaterThan(bounds.width * 0.04);
  expect(bounds.top, 'The top should not be cropped').toBeGreaterThan(
    bounds.height * 0.04
  );
  expect(
    bounds.right,
    'The right edge should have breathing room'
  ).toBeLessThan(bounds.width * 0.96);
  expect(bounds.bottom, 'The bottom should not be cropped').toBeLessThan(
    bounds.height * 0.96
  );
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

for (const width of [320, 390, 768, 1440]) {
  test(`Protein lesson stays readable and works at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/resources/biology/fold-switching');
    await page.evaluate(() => document.fonts.ready);
    const lesson = page.getByRole('region', { name: 'Explore protein shapes' });
    const steps = page.getByRole('list', { name: 'Lesson steps' });
    const checkLayout = async () => {
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width + 1);
      const crowded = await lesson
        .locator('h2, p, button')
        .evaluateAll((elements) =>
          elements
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.textContent)
        );
      expect(crowded).toEqual([]);
    };
    await checkLayout();
    await lesson.getByRole('button', { name: 'Bead 7', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(lesson.getByText('You found part 7.')).toBeVisible();

    await steps.getByRole('button', { name: 'One shape', exact: true }).click();
    const alpha = lesson.locator('[data-molecule="rfahAlpha"]');
    await alpha.scrollIntoViewIfNeeded();
    await expect(alpha).toHaveAttribute('data-viewer', 'ready', {
      timeout: 30000,
    });
    await expectWholeMolecule(alpha);
    const before = await alpha.screenshot();
    await lesson
      .getByRole('button', { name: 'Turn right ↷', exact: true })
      .click();
    await expect
      .poll(async () => !(await alpha.screenshot()).equals(before))
      .toBe(true);
    await expectWholeMolecule(alpha);
    await checkLayout();

    await steps
      .getByRole('button', { name: 'Another shape', exact: true })
      .click();
    const beta = lesson.locator('[data-molecule="rfahBeta"]');
    await beta.scrollIntoViewIfNeeded();
    await expect(beta).toHaveAttribute('data-viewer', 'ready', {
      timeout: 30000,
    });
    await expectWholeMolecule(beta);
    await checkLayout();

    await steps
      .getByRole('button', { name: 'Compare both', exact: true })
      .click();
    await lesson
      .getByRole('button', { name: 'Show the same piece', exact: true })
      .scrollIntoViewIfNeeded();
    await expect(alpha).toHaveAttribute('data-viewer', 'ready', {
      timeout: 30000,
    });
    await expect(beta).toHaveAttribute('data-viewer', 'ready');
    await lesson
      .getByRole('button', { name: 'Show the same piece', exact: true })
      .click();
    await expect(
      lesson.getByText('Orange marks the same piece in both shapes.')
    ).toBeVisible();
    await expect(lesson.locator('[data-spinning="true"]')).toHaveCount(0);
    await expectWholeMolecule(alpha);
    await expectWholeMolecule(beta);
    await checkLayout();
    const cards = lesson.locator('[data-fold]');
    const a = (await cards.nth(0).boundingBox())!;
    const b = (await cards.nth(1).boundingBox())!;
    expect(
      a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    ).toBe(false);

    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(
      page.getByText('Take another look.', { exact: false })
    ).toBeVisible();
    await page.getByRole('button', { name: 'No', exact: true }).click();
    await expect(
      page.getByText('That’s right!', { exact: false })
    ).toBeVisible();
    await page
      .getByText('Go deeper: names and sources', { exact: true })
      .click();
    await expect(
      page.getByText('The 42 shared residues', { exact: false })
    ).toBeVisible();
  });
}

test('Static structures remain available if the 3D library cannot load', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/resources/biology/fold-switching');
  await page.getByRole('button', { name: 'Compare both', exact: true }).click();
  const models = page.locator('[data-molecule]');
  await models.first().scrollIntoViewIfNeeded();
  await expect(models).toHaveCount(2);
  await expect(models.first()).toHaveAttribute('data-viewer', 'poster');
  await expect(models.last()).toHaveAttribute('data-viewer', 'poster');
  expect(
    await models
      .locator('img')
      .evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0
        )
      )
  ).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Show the same piece' })
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Turn right ↷' })
  ).toBeDisabled();
  await expect(
    page.getByText('You can also explore the shapes in these still pictures.')
  ).toBeVisible();
});

test('Model framing follows resizing and stays complete through a full turn', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/resources/biology/fold-switching');
  for (const label of ['One shape', 'Another shape']) {
    await page.getByRole('button', { name: label, exact: true }).click();
    const model = page.locator('[data-molecule]');
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-viewer', 'ready');
    for (let i = 0; i < 11; i++) {
      await page.getByRole('button', { name: 'Turn right ↷' }).click();
      await expectWholeMolecule(model);
    }
    for (const width of [1920, 768, 390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await model.scrollIntoViewIfNeeded();
      await expect(model).toHaveAttribute('data-viewer', 'ready');
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))
          )
      );
      await expectWholeMolecule(model);
      await page.getByRole('button', { name: 'Reset view' }).click();
      await expectWholeMolecule(model);
    }
  }
});
