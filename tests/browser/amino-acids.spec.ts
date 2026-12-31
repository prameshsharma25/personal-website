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
  test(`Amino-acid scenes remain framed and usable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/resources/biology/amino-acids');
    const model = page.locator('[data-amino-scene]');
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-viewer', 'ready');
    await expectFramed(model);
    await page
      .getByRole('button', { name: 'Different side chains', exact: true })
      .click();
    const choices = page.getByRole('group', { name: 'Choose an amino acid' });
    for (const name of [
      'Serine',
      'Leucine',
      'Lysine',
      'Aspartate',
      'Glycine',
    ]) {
      await choices.getByRole('button', { name: new RegExp(name) }).click();
      await model.scrollIntoViewIfNeeded();
      await expect(model).toHaveAttribute(
        'data-amino-acid',
        name.toLowerCase()
      );
      await expectFramed(model);
    }
    await expect(page.locator('figcaption')).toContainText(
      'Hydrogen atoms are not shown'
    );
    await page
      .getByRole('button', { name: 'A protein’s job', exact: true })
      .click();
    await model.scrollIntoViewIfNeeded();
    await expectFramed(model);
    await page
      .getByRole('button', { name: 'Zoom into the working parts' })
      .click();
    await expect(model).toHaveAttribute('data-amino-scene', 'site');
    await expectFramed(model);
    await page.getByRole('button', { name: 'Side chain', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Yes!');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}

test('amino-acid models support direct drag, scroll, keyboard controls, and reset', async ({
  page,
}) => {
  await page.goto('/resources/biology/amino-acids');
  await page
    .getByRole('button', { name: 'Different side chains', exact: true })
    .click();
  const model = page.locator('[data-amino-scene]');
  await model.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  const camera = () =>
    model
      .locator('canvas')
      .evaluate((canvas) =>
        (
          canvas as HTMLCanvasElement & {
            _3dmol_viewer: { getView: () => number[] };
          }
        )._3dmol_viewer.getView()
      );
  const start = await camera();
  const box = (await model.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, {
    steps: 10,
  });
  await page.mouse.up();
  expect((await camera()).slice(4)).not.toEqual(start.slice(4));
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await camera())[3]).toBe(start[3]);
  await page.getByRole('button', { name: 'Reset View', exact: true }).click();
  expect(await camera()).toEqual(start);
  const control = page.getByRole('group', {
    name: /Lysozyme interactive protein model/,
  });
  await control.focus();
  await page.keyboard.press('ArrowRight');
  expect((await camera()).slice(4)).not.toEqual(start.slice(4));
  await page.keyboard.press('Home');
  expect(await camera()).toEqual(start);
});

test('all amino-acid scenes retain their matching images without WebGL', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/resources/biology/amino-acids');
  const model = page.locator('[data-amino-scene]');
  await model.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-viewer', 'poster');
  await expect(model.locator('img')).toBeVisible();
  await model
    .locator('img')
    .evaluate((image) => (image as HTMLImageElement).decode());
  await page
    .getByRole('button', { name: 'Different side chains', exact: true })
    .click();
  await page.getByRole('button', { name: /Leucine Water-avoiding/ }).click();
  await expect(model.locator('img')).toHaveAttribute(
    'src',
    '/images/biology/amino-leucine.webp'
  );
  await model
    .locator('img')
    .evaluate((image) => (image as HTMLImageElement).decode());
  await expect(
    page.getByRole('button', { name: 'Reset View', exact: true })
  ).toBeDisabled();
});

test('the hub and lesson navigation follow amino acids, folding, structure, then two shapes', async ({
  page,
}) => {
  await page.goto('/resources');
  await expect(page.locator('#biology article h3')).toHaveText([
    'How Do Tiny Building Blocks Shape A Protein?',
    'What Helps A Protein Fold?',
    'What Are The Four Levels Of Protein Structure?',
    'How Can One Protein Have Two Shapes?',
  ]);
  await page.getByRole('link', { name: 'Start The Visual Lesson' }).click();
  await expect(page).toHaveURL(/\/resources\/biology\/amino-acids$/);
  await expect(page.locator('header')).toContainText(
    'Biology Behind the Work · 01'
  );
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: 'Next: What Helps A Protein Fold?' })
    .click();
  await expect(page.locator('header')).toContainText(
    'Biology Behind the Work · 02'
  );
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: /Next: explore the four levels/ })
    .click();
  await expect(page.locator('header')).toContainText(
    'Biology Behind the Work · 03'
  );
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: /Lesson 04: Protein Shapes/ }).click();
  await expect(page.locator('header')).toContainText('Biology Behind the Work · 04');
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: /Lesson 03: Protein Structure/ }).click();
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: 'Lesson 02: Protein Folding' })
    .click();
  await page
    .getByRole('navigation', { name: 'Continue learning' })
    .getByRole('link', { name: 'Lesson 01: Amino Acids' })
    .click();
  await expect(page).toHaveURL(/\/resources\/biology\/amino-acids$/);
});
