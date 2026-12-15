import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('homepage offers distinct proteins with matching coordinates, sources and direct interaction', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/vendor/3dmol/3Dmol-3.0.0.min.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: readFileSync('public/vendor/3dmol/3Dmol-3.0.0.min.js', 'utf8') + `
;(() => {
  const create = window.$3Dmol.createViewer;
  window.$3Dmol = { ...window.$3Dmol, createViewer: (...args) => {
    const scene = create(...args);
    if (args[0].closest('figure[data-protein]')) window.homeProteinScene = scene;
    return scene;
  }};
})();`,
  }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const figure = page.locator('figure[data-protein]');
  await figure.scrollIntoViewIfNeeded();
  for (const [protein, label, pdb, chains] of [
    ['gfp', 'GFP', '1EMA', 1],
    ['hemoglobin', 'Hemoglobin', '4HHB', 4],
    ['ubiquitin', 'Ubiquitin', '1UBQ', 1],
  ] as const) {
    await figure.getByRole('button', { name: label, exact: true }).click();
    await expect(figure).toHaveAttribute('data-rendered-model', protein);
    await expect(figure).toHaveAttribute('data-viewer', 'ready');
    expect(await page.evaluate(() => new Set((window as any).homeProteinScene.selectedAtoms({ atom: 'CA' }).map((atom: any) => atom.chain)).size)).toBe(chains);
    await figure.locator('summary').click();
    await expect(figure.getByRole('link', { name: `RCSB PDB ${pdb}` })).toHaveAttribute('href', `https://www.rcsb.org/structure/${pdb}`);
    await expect(figure.getByRole('link', { name: 'Download The Displayed Coordinates' })).toHaveAttribute('href', `/structures/showcase/${pdb}.pdb`);
    await figure.locator('summary').click();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await figure.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect.poll(() => page.evaluate(() => {
        const scene = (window as any).homeProteinScene;
        const box = document.querySelector('figure[data-protein] canvas')!.getBoundingClientRect();
        return scene.modelToScreen(scene.selectedAtoms({ atom: 'CA' })).every((point: any) => {
          const x = point.x - box.left - scrollX, y = point.y - box.top - scrollY;
          return x > 4 && x < box.width - 4 && y > 4 && y < box.height - 4;
        });
      })).toBe(true);
      if (width === 390) await figure.screenshot({ path: test.info().outputPath(`${protein}-mobile.png`) });
    }
    await figure.screenshot({ path: test.info().outputPath(`${protein}-desktop.png`) });
  }
  const getView = () => page.evaluate(() => (window as any).homeProteinScene.getView());
  const initial = await getView();
  const canvas = figure.locator('canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 65, box.y + box.height / 2 + 30, { steps: 8 });
  await page.mouse.up();
  expect(await getView()).not.toEqual(initial);
  await figure.getByRole('button', { name: 'Reset View', exact: true }).click();
  expect(await getView()).toEqual(initial);
  expect(errors).toEqual([]);
});

test('a slow protein request cannot overwrite a later selection', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/4HHB.pdb', async route => { await gate; await route.continue().catch(() => {}); });
  await page.goto('/');
  const figure = page.locator('figure[data-protein]');
  await figure.scrollIntoViewIfNeeded();
  await expect(figure).toHaveAttribute('data-viewer', 'ready');
  await figure.getByRole('button', { name: 'Hemoglobin', exact: true }).click();
  try {
    await expect(figure).toHaveAttribute('data-viewer', 'loading');
    await expect(figure.locator('canvas')).toBeHidden();
    await expect(figure.getByRole('img', { name: /Human Deoxyhemoglobin: structure preview/ })).toBeVisible();
    await figure.getByRole('button', { name: 'Ubiquitin', exact: true }).click();
    await expect(figure).toHaveAttribute('data-rendered-model', 'ubiquitin');
  } finally { release(); }
  await expect(figure).toHaveAttribute('data-model', 'ubiquitin');
  await expect(figure).toHaveAttribute('data-viewer', 'ready');
  await expect(figure.getByRole('img', { name: /3D structure of Human Ubiquitin/ })).toBeVisible();
});

test('all new proteins have visible coordinate previews when WebGL is unavailable', async ({ page }) => {
  await page.route('**/vendor/3dmol/**', route => route.abort());
  await page.goto('/');
  const figure = page.locator('figure[data-protein]');
  await figure.scrollIntoViewIfNeeded();
  await expect(figure).toHaveAttribute('data-viewer', 'fallback');
  for (const label of ['GFP', 'Hemoglobin', 'Ubiquitin']) {
    await figure.getByRole('button', { name: label, exact: true }).click();
    const poster = figure.locator('img');
    await expect(poster).toBeVisible();
    await expect.poll(() => poster.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(figure.getByRole('button', { name: 'Zoom In' })).toBeDisabled();
  }
});
