import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
});

for (const width of [390, 1440]) {
  test(`home scale journey and About grids work at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    const journey = page.getByRole('region', { name: /From science fiction/ });
    const scales = journey.getByRole('group', { name: 'Choose a scale' });
    for (const [index, label] of [
      'The cosmos',
      'Our planet',
      'A first cell',
      'Life, unfolding',
    ].entries()) {
      await scales.getByRole('button', { name: label, exact: true }).click();
      await expect(journey.locator('figure')).toHaveAttribute(
        'data-chapter',
        String(index)
      );
      await expect(journey.locator('figure')).toBeInViewport();
    }
    await journey.getByRole('button', { name: /Meiosis/ }).click();
    await expect(journey.locator('figure')).toHaveAttribute(
      'data-division',
      'meiosis'
    );
    await expect(journey.locator('figcaption')).toContainText('4 cells');
    await expect(journey.locator('figure')).toHaveAttribute(
      'data-running',
      'false'
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
    await journey
      .locator('figure')
      .screenshot({ path: test.info().outputPath('life-journey.png') });
    await page.goto('/experience');
    for (const id of ['background', 'research', 'projects']) {
      const section = page.locator(`#${id}`);
      await section.scrollIntoViewIfNeeded();
      await expect(section).toBeVisible();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
    await page
      .locator('#background')
      .screenshot({ path: test.info().outputPath('background.png') });
    await page
      .locator('#research')
      .screenshot({ path: test.info().outputPath('research.png') });
    await page
      .locator('#projects')
      .screenshot({ path: test.info().outputPath('projects.png') });
    if (width === 1440) {
      const header = page.getByRole('navigation', { name: 'Main Navigation' });
      const name = page.getByRole('link', {
        name: 'Pramesh Sharma',
        exact: true,
      });
      expect((await name.boundingBox())!.x).toBeLessThan(40);
      await expect(
        header.getByRole('link', { name: 'Contact', exact: true })
      ).toBeVisible();
    }
  });
}

test('desktop tool cards align and each preview has three distinct feature colors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/tools');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('article[data-tool]');
  const boxes = await cards.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    })
  );
  expect(boxes).toHaveLength(5);
  boxes.forEach((box) => {
    expect(Math.abs(box.width - boxes[0].width)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - boxes[0].height)).toBeLessThanOrEqual(1);
  });
  for (const card of await cards.all()) {
    const buttons = card.locator('button[class*="ToolFeatureCards"]');
    await expect(buttons).toHaveCount(3);
    const styles = await buttons.evaluateAll((elements) =>
      elements.map((el) => ({
        background: getComputedStyle(el).backgroundColor,
        height: el.getBoundingClientRect().height,
        width: el.getBoundingClientRect().width,
      }))
    );
    expect(new Set(styles.map((s) => s.background)).size).toBe(3);
    styles.forEach((s) => {
      expect(Math.abs(s.width - styles[0].width)).toBeLessThanOrEqual(1);
      expect(Math.abs(s.height - styles[0].height)).toBeLessThanOrEqual(1);
    });
  }
});

test('mobile Cell Atlas fits the page and limits rendering resolution', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/cell-atlas');
  await page.getByRole('button', { name: /Explore in 3D/ }).click();
  await expect(page.locator('[data-atlas-state]')).toHaveAttribute(
    'data-atlas-state',
    'ready'
  );
  const stage = page.getByTestId('cell-atlas-stage');
  const canvas = stage.locator('canvas');
  const size = await canvas.evaluate((el: HTMLCanvasElement) => ({
    pixels: el.width,
    width: el.getBoundingClientRect().width,
  }));
  expect(size.pixels).toBeLessThanOrEqual(size.width + 1);
  await page.getByLabel('Find a structure').fill('energy');
  await expect(
    page.getByRole('button', { name: /Mitochondrion/ })
  ).toBeVisible();
  await page.getByLabel('Find a structure').fill('xyzzy');
  await expect(page.getByRole('status')).toContainText(
    'No matching structures'
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
  await page.getByLabel('Find a structure').fill('');
  await stage.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('atlas-mobile.png') });
});
