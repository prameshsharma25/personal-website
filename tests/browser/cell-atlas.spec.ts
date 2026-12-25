import { expect, test } from '@playwright/test';

test('Cell Atlas loads its styles and mounts the interactive viewer', async ({
  page,
}) => {
  const stylesheet = await page.request.get('/cell-atlas/assets/cell-atlas.css');
  expect(stylesheet.status()).toBe(200);

  await page.goto('/tools/cell-atlas');
  await expect(page.locator('iframe[src="/cell-atlas/index.html"]')).toHaveCount(
    0
  );
  const atlas = page.locator('.atlasApp');

  await expect(atlas).toHaveCSS('color', 'rgb(38, 72, 88)');
  await expect(atlas).toHaveCSS('background-color', 'rgb(255, 247, 237)');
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
