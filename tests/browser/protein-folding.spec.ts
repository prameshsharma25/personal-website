import { test, expect, type Locator } from '@playwright/test';

async function expectFramed(model: Locator) {
  const bounds = await model.locator('canvas').evaluate((element) => {
    const source = element as HTMLCanvasElement & {
      _3dmol_viewer: { render: () => void };
    };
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
    for (let y = 0; y < copy.height; y++)
      for (let x = 0; x < copy.width; x++) {
        if (pixels[(y * copy.width + x) * 4 + 3] > 32) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    return { left, right, top, bottom, width: copy.width, height: copy.height };
  });
  expect(
    bounds.right - bounds.left,
    'Model is visibly rendered'
  ).toBeGreaterThan(bounds.width * 0.1);
  expect(bounds.left, 'Left margin').toBeGreaterThan(bounds.width * 0.04);
  expect(bounds.top, 'Top margin').toBeGreaterThan(bounds.height * 0.04);
  expect(bounds.right, 'Right margin').toBeLessThan(bounds.width * 0.96);
  expect(bounds.bottom, 'Bottom margin').toBeLessThan(bounds.height * 0.96);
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
  test(`Folding interactions work and fit at ${width}px`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/resources/biology/protein-folding');
    const lesson = page.getByRole('region', {
      name: 'Explore what helps proteins fold',
    });
    const topics = page.getByRole('list', { name: 'Folding interactions' });
    const model = lesson.locator('[data-viewer]');
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-viewer', 'ready', {
      timeout: 30000,
    });
    const controls = page.getByRole('group', { name: 'Protein view controls' });
    for (const name of [
      'The chain',
      'Water',
      'Hydrogen bonds',
      'Charges',
      'Close contacts',
      'Sulfur bridges',
    ]) {
      await topics.getByRole('button', { name, exact: false }).click();
      await model.scrollIntoViewIfNeeded();
      await expectFramed(model);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width + 1);
      expect(
        await lesson
          .locator('h2, p, button')
          .evaluateAll((elements) =>
            elements
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.textContent)
          )
      ).toEqual([]);
    }
    const initial = await model.screenshot();
    await controls.getByRole('button', { name: 'Turn right' }).click();
    await expect
      .poll(async () => !(await model.screenshot()).equals(initial))
      .toBe(true);
    await expectFramed(model);
    await controls.getByRole('button', { name: 'Show whole protein' }).click();
    await expect(model).toHaveAttribute('data-close', 'false');
    await expectFramed(model);
    await controls.getByRole('button', { name: 'Show contact guide' }).click();
    await expect(
      lesson.getByText('Highlight hidden.', { exact: false })
    ).toBeVisible();

    await topics.getByRole('button', { name: 'Close contacts' }).click();
    const spacing = page.getByRole('group', { name: 'Atom spacing' });
    await spacing.getByRole('button', { name: 'Too close' }).focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByText('Crowding their electron clouds creates strong repulsion.')
    ).toBeVisible();
    await spacing.getByRole('button', { name: 'Too far' }).click();
    await expect(
      page.getByText('Far apart, these atoms barely attract each other.')
    ).toBeVisible();
    const quiz = page.getByRole('group', { name: 'Choose a folding answer' });
    await quiz.getByRole('button', { name: 'Making a disulfide bond' }).click();
    await expect(
      page.getByText('A disulfide is a new covalent bond.', { exact: false })
    ).toBeVisible();
    await quiz.getByRole('button', { name: 'The hydrophobic effect' }).click();
    await expect(page.getByText('Exactly.', { exact: false })).toBeVisible();
  });
}

test('Folding stays readable when WebGL library is unavailable', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/resources/biology/protein-folding');
  const model = page.locator('[data-viewer]');
  await model.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-viewer', 'poster');
  for (const name of ['Hydrogen bonds', 'Sulfur bridges']) {
    await page
      .getByRole('list', { name: 'Folding interactions' })
      .getByRole('button', { name })
      .click();
    await expect(model.locator('img')).toBeVisible();
    await expect
      .poll(() =>
        model
          .locator('img')
          .evaluate((image) => (image as HTMLImageElement).naturalWidth)
      )
      .toBeGreaterThan(0);
    await expect(
      page.getByRole('button', { name: 'Turn right' })
    ).toBeDisabled();
  }
});

test('Close-ups stay framed while turning and resizing', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/resources/biology/protein-folding');
  const model = page.locator('[data-viewer]');
  await model.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  for (const name of ['Hydrogen bonds', 'Close contacts']) {
    await page.getByRole('list', { name: 'Folding interactions' }).getByRole('button', { name }).click();
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.getByRole('button', { name: 'Reset view' }).click();
      for (let quarterTurn = 0; quarterTurn < 4; quarterTurn++) {
        await expectFramed(model);
        for (let click = 0; click < 3; click++) await page.getByRole('button', { name: 'Turn right' }).click();
      }
    }
  }
});

test('Resources and Lesson 01 both lead to the folding lesson', async ({
  page,
}) => {
  await page.goto('/resources');
  await page
    .getByRole('link', { name: 'Explore What Helps Proteins Fold' })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What helps a protein fold?'
  );
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: 'Lesson 01: Amino Acids' })
    .click();
  await page
    .getByRole('link', { name: 'Next: What Helps A Protein Fold?' })
    .click();
  await expect(page).toHaveURL(/\/resources\/biology\/protein-folding$/);
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: 'Biology Lessons' })
    .click();
  await expect(page).toHaveURL(/\/resources#biology$/);
});
