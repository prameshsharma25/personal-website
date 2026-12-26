import { expect, test } from '@playwright/test';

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
    page.getByRole('region', { name: 'Explore the cell' })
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

test('Cell Atlas steps use distinct symbols and update the 3D model on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools');

  const previewCard = page.locator('[data-tool="cell-atlas"]');
  const guide = previewCard.getByRole('region', {
    name: 'Explore the cell',
  });
  const anatomyCard = guide.getByRole('button', { name: /Cell anatomy/ });
  const navigationCard = guide.getByRole('button', { name: /3D navigation/ });
  const functionCard = guide.getByRole('button', { name: /Cell functions/ });
  const detail = guide.locator('#cell-atlas-guide-detail');
  const stage = previewCard.getByTestId('cell-atlas-3d-stage');
  const expectCompactDetail = async () => {
    const detailBounds = await detail.boundingBox();
    const descriptionBounds = await detail.locator('p').boundingBox();
    expect(detailBounds && descriptionBounds).toBeTruthy();
    expect(detailBounds!.height).toBeLessThan(160);
    expect(
      detailBounds!.y +
        detailBounds!.height -
        (descriptionBounds!.y + descriptionBounds!.height)
    ).toBeLessThanOrEqual(20);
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
  await expect(guide).toHaveCSS('background-image', /rgba\(233, 247, 239/);
  await expect(
    guide.getByRole('group', { name: 'Cell Atlas guide' }).getByRole('button')
  ).toHaveCount(3);
  await expect(guide.locator('button svg')).toHaveCount(3);
  await expect(stage.locator('canvas')).toHaveCount(1);
  await expect(stage).toHaveAttribute('data-preview-step', 'anatomy');
  await expectCompactDetail();
  await navigationCard.click();
  await expect(navigationCard).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText('closer view');
  await expectCompactDetail();
  await expect(stage).toHaveAttribute('data-preview-step', 'navigation');
  await functionCard.click();
  await expect(functionCard).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText('Golgi apparatus');
  await expectCompactDetail();
  await expect(stage).toHaveAttribute('data-preview-step', 'function');

  const widths = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});
