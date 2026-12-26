import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const figure = (page: Page) =>
  page.getByRole('figure', { name: 'Amyloid Structure Preview' });

async function observeModel(page: Page) {
  // Inspect the real renderer and real deposited coordinates, without mocking WebGL.
  await page.route('**/vendor/3dmol/3Dmol-3.0.0.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        readFileSync('public/vendor/3dmol/3Dmol-3.0.0.min.js', 'utf8') +
        `
;(() => {
  const library = window.$3Dmol;
  window.$3Dmol = { ...library, createViewer(...args) {
    const scene = library.createViewer(...args);
    if (args[0].closest('[data-molecule="amyloidChainbow"]')) window.amyloidPreviewScene = scene;
    return scene;
  }};
})();`,
    })
  );
}

async function residues(page: Page) {
  return page.evaluate(() =>
    (window as any).amyloidPreviewScene
      .selectedAtoms({ atom: 'CA' })
      .map((atom: any) => ({
        chain: atom.chain,
        resi: atom.resi,
        resn: atom.resn,
        color: atom.style.cartoon?.color,
        colorscheme: atom.style.cartoon?.colorscheme,
        thickness: atom.style.cartoon?.thickness,
        stickColors: atom.style.stick?.colorscheme,
        stick: Boolean(atom.style.stick),
      }))
  );
}

test('real amyloid callouts highlight the stated chains and residues without moving the camera', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeModel(page);
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  await expect(
    preview.getByText('Hover Or Tap To Explore', { exact: true })
  ).toHaveCount(0);
  await expect(preview.locator('[data-viewer="ready"] canvas')).toBeVisible();
  const camera = await page.evaluate(() =>
    (window as any).amyloidPreviewScene.getView()
  );
  const geometry = await residues(page);
  expect(new Set(geometry.map((atom: any) => atom.chain)).size).toBe(12);
  expect(geometry).toHaveLength(384);
  expect(
    geometry.every(
      (atom: any) => atom.color === 'spectrum' && atom.colorscheme === 'roygb'
    )
  ).toBe(true);
  const neighbors = geometry.filter((atom: any) => atom.thickness > 0.5);
  expect(neighbors).toHaveLength(64);
  expect(neighbors.every((atom: any) => ['C', 'D'].includes(atom.chain))).toBe(
    true
  );
  for (const chain of new Set(geometry.map((atom: any) => atom.chain))) {
    const positions = geometry
      .filter((atom: any) => atom.chain === chain)
      .map((atom: any) => atom.resi);
    expect(Math.min(...positions)).toBe(9);
    expect(Math.max(...positions)).toBe(40);
  }

  await preview.getByRole('button', { name: 'Packing', exact: true }).click();
  await expect(preview).toHaveAttribute('data-topic', 'packing');
  const packing = await residues(page);
  expect(
    packing.every(
      (atom: any) => atom.color === 'spectrum' && atom.colorscheme === 'roygb'
    )
  ).toBe(true);
  const thick = packing.filter((atom: any) => atom.thickness > 0.5);
  expect(thick).toHaveLength(132);
  expect(thick.every((atom: any) => atom.resi >= 30 && atom.resi <= 40)).toBe(
    true
  );
  expect(
    packing
      .filter((atom: any) => atom.stick)
      .every(
        (atom: any) =>
          atom.stickColors.prop === 'resi' &&
          atom.stickColors.gradient === 'roygb' &&
          atom.stickColors.min === 40 &&
          atom.stickColors.max === 9
      )
  ).toBe(true);
  expect(packing.filter((atom: any) => atom.stick).length).toBe(22);
  expect(
    packing
      .filter((atom: any) => atom.stick)
      .every((atom: any) => ['C', 'I'].includes(atom.chain))
  ).toBe(true);

  await preview
    .getByRole('button', { name: 'Energetics', exact: true })
    .click();
  await expect(preview).toHaveAttribute('data-topic', 'energetics');
  const energy = await residues(page);
  expect(
    energy.every(
      (atom: any) => atom.color === 'spectrum' && atom.colorscheme === 'roygb'
    )
  ).toBe(true);
  expect(
    energy.filter(
      (atom: any) => atom.thickness > 0.5 && atom.resi >= 17 && atom.resi <= 21
    )
  ).toHaveLength(60);
  const charged = energy.filter((atom: any) => atom.stick);
  expect(charged).toHaveLength(4);
  expect(
    charged.every(
      (atom: any) =>
        ['C', 'I'].includes(atom.chain) &&
        ((atom.resi === 23 && atom.resn === 'ASP') ||
          (atom.resi === 28 && atom.resn === 'LYS'))
    )
  ).toBe(true);
  await expect(preview).toContainText('not energy values');
  await preview.getByRole('button', { name: 'Geometry', exact: true }).click();
  expect((await residues(page)).some((atom: any) => atom.stick)).toBe(false);
  expect(
    await page.evaluate(() => (window as any).amyloidPreviewScene.getView())
  ).toEqual(camera);
  expect(errors).toEqual([]);
});

test('hover previews, keyboard selection, rotation and motion preferences work together', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  const model = preview.locator('[data-molecule="amyloidChainbow"]');
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await preview.getByRole('button', { name: 'Packing', exact: true }).hover();
  await expect(preview).toHaveAttribute('data-topic', 'packing');
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await page.mouse.move(1, 1);
  await expect(preview).toHaveAttribute('data-topic', 'geometry');
  await expect(model).toHaveAttribute('data-spinning', 'true');
  const energy = preview.getByRole('button', {
    name: 'Energetics',
    exact: true,
  });
  await energy.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(energy).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveAttribute('data-topic', 'energetics');
  await expect(preview.getByRole('button', { name: /Rotation/ })).toHaveCount(0);
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page
    .getByRole('figure', { name: 'Paper To Structure Preview' })
    .scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await preview.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await expect(
    preview.getByRole('button', { name: /Rotation/ })
  ).toHaveCount(0);
});

test('a callout selected while the coordinates load is applied to the initial model', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeModel(page);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/structures/amyloid/2LMN-model1.pdb', async (route) => {
    await waiting;
    await route.fulfill({
      contentType: 'text/plain',
      body: readFileSync('public/structures/amyloid/2LMN-model1.pdb', 'utf8'),
    });
  });
  try {
    await page.goto('/tools');
    await figure(page).scrollIntoViewIfNeeded();
    await figure(page)
      .getByRole('button', { name: 'Energetics', exact: true })
      .click();
    release();
    await expect(figure(page).locator('[data-viewer="ready"]')).toBeVisible();
    expect(
      (await residues(page)).filter(
        (atom: any) =>
          atom.thickness > 0.5 && atom.resi >= 17 && atom.resi <= 21
      ).length
    ).toBe(60);
  } finally {
    release();
  }
});

test('the real coordinate poster survives unavailable WebGL and disabled JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.locator('[data-viewer="poster"]')).toBeVisible();
  await expect(preview.locator('img')).toHaveAttribute(
    'src',
    '/images/projects/amyloid-2lmn-chainbow.webp'
  );
  await expect(
    preview.getByText('Structure Poster', { exact: false })
  ).toBeVisible();
  expect(
    await preview
      .locator('img')
      .evaluate((img) => (img as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0);
  await preview.getByRole('button', { name: 'Packing', exact: true }).click();
  const detail = preview.locator('[aria-live="polite"]');
  await expect(detail).toContainText(
    'Explore how regions of the structure fit together'
  );
  await expect(detail).not.toContainText('residues 30 to 40');
  await expect(detail).not.toContainText('chains C and I');
  await expect(
    preview.getByRole('heading', { name: 'Where Side Chains Meet' })
  ).toBeVisible();
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
  });
  try {
    const nojs = await context.newPage();
    await nojs.goto('/tools');
    await expect(figure(nojs).locator('img')).toBeVisible();
    expect(
      await figure(nojs)
        .locator('img')
        .evaluate((img) => (img as HTMLImageElement).naturalWidth)
    ).toBeGreaterThan(0);
    await expect(
      figure(nojs).getByRole('link', { name: 'PDB 2LMN Source' })
    ).toHaveAttribute('href', 'https://www.rcsb.org/structure/2LMN');
  } finally {
    await context.close();
  }
});

test('all callouts fit narrow screens and touch selections persist', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/tools');
    const preview = figure(page);
    for (const width of [390, 320, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await preview.scrollIntoViewIfNeeded();
      for (const topic of ['Geometry', 'Packing', 'Energetics']) {
        await preview.getByRole('button', { name: topic, exact: true }).tap();
        await expect(preview).toHaveAttribute(
          'data-topic',
          topic.toLowerCase()
        );
        const fits = await preview.evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1
        );
        expect(fits).toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1
          )
        ).toBe(true);
      }
    }
  } finally {
    await context.close();
  }
});
