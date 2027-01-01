import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const figure = (page: Page) =>
  page.getByRole('figure', { name: 'Annotated Protein Preview' });
async function observeModel(page: Page) {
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
    if (args[0].closest('[data-molecule="annotationLysozyme"]')) window.annotationPreviewScene = scene;
    return scene;
  }};
})();`,
    })
  );
}
const modelState = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as any).annotationPreviewScene;
    return {
      camera: scene.getView(),
      residues: scene
        .selectedAtoms({ atom: 'CA' })
        .filter((atom: any) => atom.style.stick)
        .map((atom: any) => ({
          resi: atom.resi,
          color: atom.style.cartoon.color,
        })),
      labels: scene.labels.map((label: any) => ({
        text: label.text,
        position: label.stylespec.position,
      })),
    };
  });

test('real annotations highlight their mapped residues and label actual coordinates without accumulating labels', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await observeModel(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  await expect(
    preview.getByText('Hover Or Tap An Annotation', { exact: true })
  ).toHaveCount(0);
  const featureButtons = preview
    .getByRole('group', { name: 'Explore Protein Annotations' })
    .getByRole('button');
  await expect(featureButtons.nth(0)).toHaveAccessibleName('Active Site');
  await expect(featureButtons.nth(1)).toHaveAccessibleName('Binding Site');
  await expect(featureButtons.nth(2)).toHaveAccessibleName('Disulfide Bond');
  await expect(featureButtons.locator('small')).toHaveCount(0);
  await expect(preview.locator('[data-viewer="ready"] canvas')).toBeVisible();
  await expect(
    preview.locator('[class*="detailContent"] p').first()
  ).toHaveText(
    'View annotated active-site residues in the structure and inspect their mapping to the reference sequence.'
  );
  await expect(
    preview.locator('[class*="detailContent"] p').first()
  ).not.toContainText('Glu35');
  const initial = await modelState(page);
  expect(initial.residues).toEqual([
    { resi: 35, color: '#ffbdb2' },
    { resi: 52, color: '#ffbdb2' },
  ]);
  expect(initial.labels.map((label: any) => label.text)).toEqual([
    'Glu35',
    'Asp52',
  ]);
  const anchors = await page.evaluate(() => {
    const scene = (window as any).annotationPreviewScene;
    return [35, 52].map((resi) => {
      const atom = scene.selectedAtoms({ chain: 'A', resi, atom: 'CA' })[0];
      return { x: atom.x, y: atom.y, z: atom.z };
    });
  });
  expect(initial.labels.map((label: any) => label.position)).toEqual(anchors);
  for (let i = 0; i < 4; i++) {
    await preview.getByRole('button', { name: /Binding Site/ }).click();
    await expect(preview).toHaveAttribute('data-feature', 'binding');
    await expect(
      preview.locator('[class*="detailContent"] p').first()
    ).toHaveText(
      'Review residues associated with binding and see how annotations map onto the structure.'
    );
    const binding = await modelState(page);
    expect(binding.residues).toEqual([{ resi: 101, color: '#d1df91' }]);
    expect(binding.labels.map((label: any) => label.text)).toEqual(['Asp101']);
    await preview.getByRole('button', { name: /Disulfide Bond/ }).click();
    const bond = await modelState(page);
    expect(bond.residues.map((residue: any) => residue.resi)).toEqual([6, 127]);
    expect(bond.labels.map((label: any) => label.text)).toEqual([
      'Cys6 · Cys127',
    ]);
    await preview.getByRole('button', { name: /Active Site/ }).click();
    expect(await modelState(page)).toEqual(initial);
  }
  const detail = preview.locator('[aria-live="polite"]');
  await expect(detail.locator('h3')).toHaveCount(1);
  await expect(detail.locator('p')).toHaveCount(1);
  await expect(detail.locator('a, ul, small, span')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('hover and keyboard preview annotations, pause motion, and keep the clicked choice', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  const model = preview.locator('[data-molecule="annotationLysozyme"]');
  await expect(model).toHaveAttribute('data-viewer', 'ready');
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await preview.getByRole('button', { name: /Binding Site/ }).hover();
  await expect(preview).toHaveAttribute('data-feature', 'binding');
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await page.mouse.move(1, 1);
  await expect(preview).toHaveAttribute('data-feature', 'active');
  const bond = preview.getByRole('button', { name: /Disulfide Bond/ });
  await bond.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(bond).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveAttribute('data-feature', 'disulfide');
  await expect(preview.getByRole('button', { name: /Rotation/ })).toHaveCount(
    0
  );
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await page.mouse.move(1, 1);
  await preview.scrollIntoViewIfNeeded();
  await expect(model).toHaveAttribute('data-spinning', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(model).toHaveAttribute('data-spinning', 'false');
  await expect(preview.getByRole('button', { name: /Rotation/ })).toHaveCount(
    0
  );
});

test('labels use the latest annotation when it changes during structure loading', async ({
  page,
}) => {
  await observeModel(page);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/tools/protein-annotations/1LYZ.pdb', async (route) => {
    await waiting;
    await route.fulfill({
      contentType: 'text/plain',
      body: readFileSync('public/tools/protein-annotations/1LYZ.pdb', 'utf8'),
    });
  });
  try {
    await page.goto('/tools');
    await figure(page).scrollIntoViewIfNeeded();
    await figure(page)
      .getByRole('button', { name: /Binding Site/ })
      .click();
    release();
    await expect(figure(page).locator('[data-viewer="ready"]')).toBeVisible();
    expect(
      (await modelState(page)).labels.map((label: any) => label.text)
    ).toEqual(['Asp101']);
  } finally {
    release();
  }
});

test('the coordinate poster and source annotations remain readable without 3D or JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools');
  const preview = figure(page);
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.locator('[data-viewer="poster"]')).toBeVisible();
  await expect(
    preview.getByText('Structure Poster', { exact: false })
  ).toBeVisible();
  expect(
    await preview
      .locator('img')
      .evaluate((img) => (img as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0);
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
  });
  try {
    const nojs = await context.newPage();
    await nojs.goto('/tools');
    await expect(figure(nojs).locator('img')).toBeVisible();
    await expect(figure(nojs)).toContainText('Active-Site Annotations');
    await expect(figure(nojs)).not.toContainText('Glu35 · Asp52');
    await expect(
      figure(nojs).getByRole('link', { name: 'PDB 1LYZ Source' })
    ).toHaveAttribute('href', 'https://www.rcsb.org/structure/1LYZ');
  } finally {
    await context.close();
  }
});

test('touch annotation choices and residue labels fit mobile and tablet layouts', async ({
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
    await observeModel(page);
    await page.goto('/tools');
    const preview = figure(page);
    for (const width of [390, 320, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await preview.scrollIntoViewIfNeeded();
      await expect(preview.locator('[data-viewer="ready"]')).toBeVisible();
      for (const name of ['Active Site', 'Binding Site', 'Disulfide Bond']) {
        const button = preview.getByRole('button', { name: new RegExp(name) });
        await button.tap();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        expect(
          await preview.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
        ).toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1
          )
        ).toBe(true);
        const positions = await page.evaluate(() => {
          const scene = (window as any).annotationPreviewScene;
          const canvas = document.querySelector(
            '[data-molecule="annotationLysozyme"] canvas'
          )!;
          const box = canvas.getBoundingClientRect();
          return scene.labels.map((label: any) => {
            const position = scene.modelToScreen(label.stylespec.position);
            return {
              x: position.x - box.left - window.scrollX,
              y: position.y - box.top - window.scrollY,
              width: box.width,
              height: box.height,
            };
          });
        });
        for (const p of positions) {
          expect(p.x).toBeGreaterThan(35);
          expect(p.x).toBeLessThan(p.width - 35);
          expect(p.y).toBeGreaterThan(35);
          expect(p.y).toBeLessThan(p.height - 35);
        }
      }
    }
  } finally {
    await context.close();
  }
});
