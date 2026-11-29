import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const preview = (page: Page) =>
  page.getByRole('figure', { name: 'Paper To Structure Preview' });
const beamPosition = (page: Page) =>
  preview(page).locator('[data-scan-beam]').getAttribute('transform');

test('the page scan reveals all three real structures in order and resumes without resetting', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const coordinates: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/structures/')) coordinates.push(request.url());
  });
  await page.goto('/tools');
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect(frame.locator('[data-viewer="ready"]')).toHaveCount(3);
  await expect(frame).toHaveAttribute('data-phase', '1');
  await expect(frame.locator('[data-conformation="2OUG"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.locator('[data-conformation="2LCL"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect(frame.locator('[data-molecule="rfahAlpha"]')).toHaveAttribute(
    'data-spinning',
    'true'
  );
  await expect(frame.locator('[data-molecule="rfahBeta"]')).toHaveAttribute(
    'data-spinning',
    'false'
  );

  await frame.getByRole('button', { name: 'Pause Animation' }).click();
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const paused = await beamPosition(page);
  const phase = await frame.getAttribute('data-phase');
  await page.waitForTimeout(600);
  expect(await beamPosition(page)).toBe(paused);
  await expect(frame).toHaveAttribute('data-phase', phase!);
  for (const model of ['rfahAlpha', 'rfahBeta', 'paperKaiB'])
    await expect(frame.locator(`[data-molecule="${model}"]`)).toHaveAttribute(
      'data-spinning',
      'false'
    );
  await frame.getByRole('button', { name: 'Resume Animation' }).click();
  await expect.poll(() => beamPosition(page)).not.toBe(paused);
  await expect(frame).toHaveAttribute('data-phase', '2', { timeout: 6000 });
  await expect(frame.locator('[data-conformation="2LCL"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.locator('[data-conformation="5JYT"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect(frame).toHaveAttribute('data-phase', '3');
  await expect(frame.locator('[data-conformation="5JYT"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.locator('[data-molecule="paperKaiB"]')).toHaveAttribute(
    'data-spinning',
    'true'
  );
  await expect(frame.getByRole('link', { name: /PDB 5JYT/ })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/5JYT'
  );
  await expect(frame.getByRole('link', { name: /PDB 2OUG/ })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2OUG'
  );
  await expect(frame.getByRole('link', { name: /PDB 2LCL/ })).toHaveAttribute(
    'href',
    'https://www.rcsb.org/structure/2LCL'
  );
  expect(coordinates.some((url) => url.endsWith('/2OUG-CTD.pdb'))).toBe(true);
  expect(coordinates.some((url) => url.endsWith('/2LCL-CTD.pdb'))).toBe(true);
  expect(coordinates.some((url) => url.endsWith('/5JYT-model1.pdb'))).toBe(
    true
  );
  await expect(frame.getByText('RfaH · Crystal Structure')).toHaveCount(0);
  await expect(frame.getByText(/2.10 Å/)).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-phase', '0', { timeout: 6000 });
  expect(errors).toEqual([]);
});

test('scanning and rotation stop offscreen, in a hidden tab and for reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools');
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect(frame).toHaveAttribute('data-phase', '1');
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const away = await beamPosition(page);
  await page.waitForTimeout(300);
  expect(await beamPosition(page)).toBe(away);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect.poll(() => beamPosition(page)).not.toBe(away);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  const hidden = await beamPosition(page);
  await page.waitForTimeout(300);
  expect(await beamPosition(page)).toBe(hidden);
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(frame).toHaveAttribute('data-scanning', 'false');
  await expect(frame).toHaveAttribute('data-phase', '3');
  await expect(
    frame.getByRole('button', { name: 'Animation Paused' })
  ).toBeDisabled();
  for (const model of ['rfahAlpha', 'rfahBeta', 'paperKaiB'])
    await expect(frame.locator(`[data-molecule="${model}"]`)).toHaveAttribute(
      'data-spinning',
      'false'
    );
});

test('three compact structure cards and source links fit mobile and desktop', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/3Dmol-3.0.0.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        readFileSync('public/vendor/3dmol/3Dmol-3.0.0.min.js', 'utf8') +
        `
;(() => {
  const library = window.$3Dmol;
  window.paperPreviewScenes = {};
  window.$3Dmol = {...library, createViewer(...args) {
    const scene = library.createViewer(...args);
    const model = args[0].closest('[data-molecule]')?.dataset.molecule;
    if (model) window.paperPreviewScenes[model] = scene;
    return scene;
  }};
})();`,
    })
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools');
  const frame = preview(page);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.locator('[data-viewer="ready"]')).toHaveCount(3);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    ).toBe(true);
    for (const pdb of ['2OUG', '2LCL', '5JYT']) {
      await expect(
        frame.getByRole('link', { name: new RegExp(`PDB ${pdb}`) })
      ).toBeVisible();
      const tile = frame.locator(`[data-conformation="${pdb}"]`);
      expect(
        await tile.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
      ).toBe(true);
      const size = await tile.boundingBox();
      expect(size!.height).toBeLessThanOrEqual(146);
      expect(size!.width).toBeLessThanOrEqual(206);
    }
    // A short, wide viewport previously cropped the alpha helical model.
    await expect
      .poll(() =>
        page.evaluate(() => {
          return ['rfahAlpha', 'rfahBeta', 'paperKaiB'].every((model) => {
            const scene = (window as any).paperPreviewScenes[model];
            const canvas = document.querySelector(
              `[data-molecule="${model}"] canvas`
            )!;
            const box = canvas.getBoundingClientRect();
            const atoms = scene.selectedAtoms({ atom: 'CA' });
            return (
              atoms.length > 0 &&
              scene.modelToScreen(atoms).every((point: any) => {
                const x = point.x - box.left - scrollX;
                const y = point.y - box.top - scrollY;
                return (
                  x > 3 && x < box.width - 3 && y > 3 && y < box.height - 3
                );
              })
            );
          });
        })
      )
      .toBe(true);
    await frame.screenshot({ path: `.local/paper-scan-${width}.png` });
  }
});

test('the coordinate posters remain available without WebGL or JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools');
  const frame = preview(page);
  await frame.scrollIntoViewIfNeeded();
  await expect(frame.locator('[data-viewer="poster"]')).toHaveCount(3);
  for (const image of await frame.locator('img').all()) {
    await expect(image).toBeVisible();
    expect(
      await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)
    ).toBeGreaterThan(0);
  }
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const nojs = await context.newPage();
    await nojs.goto('/tools');
    for (const image of await preview(nojs).locator('img').all()) {
      await expect(image).toBeVisible();
      expect(
        await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)
      ).toBeGreaterThan(0);
    }
    await expect(preview(nojs).getByRole('link')).toHaveCount(3);
  } finally {
    await context.close();
  }
});
