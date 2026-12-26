import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const preview = (page: Page) =>
  page.getByRole('figure', { name: 'Paper To Structure Preview' });
const beamPosition = (page: Page) =>
  preview(page).locator('[data-scan-beam]').getAttribute('transform');

test('publication preview capability cards use concise labels and unique symbols', async ({
  page,
}) => {
  await page.goto('/tools');
  const frame = preview(page);
  const cards = frame
    .getByRole('group', { name: 'Explore paper viewer capabilities' })
    .getByRole('button');

  await expect(cards).toHaveCount(3);
  await expect(cards.locator('svg')).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAttribute('data-symbol', 'search');
  await expect(cards.nth(1)).toHaveAttribute('data-symbol', 'model');
  await expect(cards.nth(2)).toHaveAttribute('data-symbol', 'context');
  await expect(cards.nth(0).locator('span').first()).toHaveCSS(
    'color',
    'rgb(255, 198, 124)'
  );
  await expect(cards.nth(1).locator('span').first()).toHaveCSS(
    'color',
    'rgb(131, 239, 198)'
  );
  await expect(cards.nth(2).locator('span').first()).toHaveCSS(
    'color',
    'rgb(198, 175, 255)'
  );
  await expect(cards.nth(0).locator('strong')).toHaveCSS(
    'color',
    'rgb(255, 198, 124)'
  );
  await expect(cards.nth(1).locator('strong')).toHaveCSS(
    'color',
    'rgb(131, 239, 198)'
  );
  await expect(cards.nth(2).locator('strong')).toHaveCSS(
    'color',
    'rgb(198, 175, 255)'
  );
  await expect(cards.nth(0)).toHaveAccessibleName('Find references');
  await expect(cards.nth(1)).toHaveAccessibleName('Open in 3D');
  await expect(cards.nth(2)).toHaveAccessibleName('Read in context');
  await expect(frame.locator('figcaption')).toContainText(
    'From The Paper Into 3D'
  );
  await expect(cards.locator('small')).toHaveCount(0);
  const detail = frame.locator('[aria-live="polite"]');
  const expectSelectedColor = async (index: number, color: string) => {
    await expect(cards.nth(index)).toHaveCSS('border-top-color', color);
    await expect(detail.locator('h3')).toHaveCSS('color', color);
  };
  await expect(detail).toContainText('matched structures');
  await expect(detail.locator('h3')).toHaveText('Find Structure References');
  await expect(detail.locator('ul li')).toHaveText([
    'Protein mentions',
    'Structure links',
    'PDB IDs',
  ]);
  const symbol = await cards.nth(0).locator('svg').boundingBox();
  const title = await cards.nth(0).locator('strong').boundingBox();
  expect(symbol && title && symbol.y + symbol.height < title.y).toBe(true);
  await expectSelectedColor(0, 'rgb(255, 198, 124)');
  await cards.nth(1).click();
  await expect(detail.locator('h3')).toHaveText('Open Structures In 3D');
  await expect(detail).toContainText('Rotate its model');
  await expectSelectedColor(1, 'rgb(131, 239, 198)');
  await expect(detail.locator('ul li')).toHaveText([
    '3D model',
    'Rotate & inspect',
    'PDB record',
  ]);
  await cards.nth(2).click();
  await expect(detail.locator('h3')).toHaveText(
    'Keep Paper And Structure Together'
  );
  await expect(detail).toContainText('Keep the source sentence and its structure together');
  await expectSelectedColor(2, 'rgb(198, 175, 255)');
  await expect(detail.locator('ul li')).toHaveText([
    'Source passage',
    'Figures & captions',
    'Return to text',
  ]);
});

test('the publication launch button sits at the bottom of its information card', async ({
  page,
}) => {
  await page.goto('/tools');
  const copy = page.locator(
    '[data-tool="papers"] [class*="toolCopy__"]'
  );
  const launch = copy.locator('[class*="toolLaunch__"]');

  for (const width of [390, 750, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    const metrics = await copy.evaluate((element) => {
      const footer = element.querySelector('[class*="toolLaunch__"]');
      if (!footer) throw new Error('Publication launch footer missing');
      return {
        bottomGap:
          element.getBoundingClientRect().bottom -
          footer.getBoundingClientRect().bottom,
        paddingBottom: Number.parseFloat(getComputedStyle(element).paddingBottom),
      };
    });
    expect(
      metrics.bottomGap,
      `Publication launch button is not bottom-aligned at ${width}px`
    ).toBeLessThanOrEqual(metrics.paddingBottom + 1);
    await expect(launch.getByRole('link', { name: /Read A Paper/ })).toBeVisible();
  }
});

test('the page scan reveals one protein only after its label is scanned and clears at each loop', async ({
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
  await expect(frame).toHaveAttribute('data-phase', '0');
  await expect(frame.locator('[data-conformation]:visible')).toHaveCount(0);
  // Observe actual visibility on every frame, including transitions and cycle wrap.
  await page.evaluate(() => {
    (window as any).paperVisibilityErrors = [];
    (window as any).paperPhaseHistory = [];
    const check = () => {
      const cards = Array.from(
        document.querySelectorAll('[data-conformation]')
      );
      const visible = cards.filter((card) => {
        const content = card.firstElementChild!;
        return (
          getComputedStyle(card).visibility === 'visible' &&
          getComputedStyle(content).visibility === 'visible' &&
          Number(getComputedStyle(content).opacity) > 0
        );
      });
      const frame = document.querySelector(
        '[aria-label="Paper To Structure Preview"]'
      )!;
      const phase = Number(frame.getAttribute('data-phase'));
      const transform = frame
        .querySelector('[data-scan-beam]')!
        .getAttribute('transform')!;
      const y = Number(transform.match(/translate\(0 ([\d.]+)\)/)![1]);
      const phaseHistory = (window as any).paperPhaseHistory as {
        phase: number;
        revealed: string[];
        visible: string[];
      }[];
      const revealed = cards
        .filter((card) => card.getAttribute('data-revealed') === 'true')
        .map((card) => card.getAttribute('data-conformation')!);
      if (phaseHistory.at(-1)?.phase !== phase) {
        phaseHistory.push({
          phase,
          revealed,
          visible: visible.map(
            (card) => card.getAttribute('data-conformation')!
          ),
        });
      } else {
        phaseHistory[phaseHistory.length - 1].revealed = revealed;
        phaseHistory[phaseHistory.length - 1].visible = visible.map(
          (card) => card.getAttribute('data-conformation')!
        );
      }
      const thresholds: Record<string, number> = {
        '1EMA': 114,
        '4HHB': 181,
        '1UBQ': 248,
      };
      const early = visible.some(
        (card) => y + 0.02 < thresholds[card.getAttribute('data-conformation')!]
      );
      const expected = ['1EMA', '4HHB', '1UBQ'][phase - 1];
      const unexpected = visible.some(
        (card) =>
          phase === 0 || card.getAttribute('data-conformation') !== expected
      );
      // The incoming model may still be transparent on the first reveal frame.
      if (
        (visible.length > 1 || unexpected || early) &&
        (window as any).paperVisibilityErrors.length < 10
      )
        (window as any).paperVisibilityErrors.push({
          y,
          phase,
          visible: visible.map((card) =>
            card.getAttribute('data-conformation')
          ),
        });
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  await expect(frame).toHaveAttribute('data-scanning', 'true');
  await expect(frame.locator('[data-viewer="ready"]')).toHaveCount(3);
  await expect(frame).toHaveAttribute('data-phase', '1');
  await expect(frame.locator('[data-conformation="1EMA"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await expect(frame.locator('[data-conformation="4HHB"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect(frame.locator('[data-molecule="gfp"]')).toHaveAttribute(
    'data-spinning',
    'true'
  );
  await expect(frame.locator('[data-molecule="hemoglobin"]')).toHaveAttribute(
    'data-spinning',
    'false'
  );

  await expect(frame.getByRole('button', { name: /Animation/ })).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-phase', '2', { timeout: 6000 });
  await expect(frame.locator('[data-conformation="1EMA"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect(frame.getByRole('link', { name: /PDB 4HHB/ })).toBeVisible();
  await expect(frame.locator('[data-conformation="4HHB"]')).toHaveAttribute(
    'data-revealed',
    'true'
  );
  await frame.screenshot({ path: '.local/paper-active-4hhb.png' });
  await expect(frame.locator('[data-conformation="1UBQ"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as any).paperPhaseHistory.some(
            (entry: { phase: number; revealed: string[] }) =>
              entry.phase === 3 && entry.revealed.includes('1UBQ')
          )
        ),
      { timeout: 12000 }
    )
    .toBe(true);
  const phaseThree = await page.evaluate(() =>
    (window as any).paperPhaseHistory.find(
      (entry: { phase: number; revealed: string[] }) =>
        entry.phase === 3 && entry.revealed.includes('1UBQ')
    )
  );
  expect(phaseThree?.revealed).toEqual(['1UBQ']);
  await expect(
    frame.getByRole('link', { name: /PDB 1EMA/, includeHidden: true })
  ).toHaveAttribute('href', 'https://www.rcsb.org/structure/1EMA');
  await expect(
    frame.getByRole('link', { name: /PDB 4HHB/, includeHidden: true })
  ).toHaveAttribute('href', 'https://www.rcsb.org/structure/4HHB');
  expect(coordinates.some((url) => url.endsWith('/1EMA.pdb'))).toBe(true);
  expect(coordinates.some((url) => url.endsWith('/4HHB.pdb'))).toBe(true);
  expect(coordinates.some((url) => url.endsWith('/1UBQ.pdb'))).toBe(true);
  await expect(frame.getByText('RfaH · Crystal Structure')).toHaveCount(0);
  await expect(frame.getByText(/2.10 Å/)).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-phase', '0', { timeout: 6000 });
  await expect(frame.locator('[data-conformation]:visible')).toHaveCount(0);
  await expect(frame.locator('[data-conformation="1UBQ"]')).toHaveAttribute(
    'data-revealed',
    'false'
  );
  expect(
    await page.evaluate(() => (window as any).paperVisibilityErrors)
  ).toEqual([]);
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
  await page.waitForTimeout(100);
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
  await page.waitForTimeout(100);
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
  const reducedPhase = await frame.getAttribute('data-phase');
  const reducedBeam = await beamPosition(page);
  await page.waitForTimeout(300);
  await expect(frame).toHaveAttribute('data-phase', reducedPhase!);
  expect(await beamPosition(page)).toBe(reducedBeam);
  await expect(
    frame.locator('[data-conformation][data-revealed="true"]')
  ).toHaveCount(1);
  await expect(frame.getByRole('button', { name: /Animation/ })).toHaveCount(0);
  for (const model of ['gfp', 'hemoglobin', 'ubiquitin'])
    await expect(frame.locator(`[data-molecule="${model}"]`)).toHaveAttribute(
      'data-spinning',
      'false'
    );
});

test('one visible protein retains compact layout and all models fit mobile and desktop', async ({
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
    await expect(
      frame.locator('[data-conformation][data-revealed="true"]')
    ).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    ).toBe(true);
    for (const pdb of ['1EMA', '4HHB', '1UBQ']) {
      const link = frame.getByRole('link', {
        name: new RegExp(`PDB ${pdb}`),
        includeHidden: true,
      });
      await expect(link).toHaveAttribute(
        'href',
        `https://www.rcsb.org/structure/${pdb}`
      );
      if (pdb === '1EMA') await expect(link).toBeVisible();
      else await expect(link).toBeHidden();
      const tile = frame.locator(`[data-conformation="${pdb}"]`);
      expect(
        await tile.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
      ).toBe(true);
      const size = await tile.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return { width: box.width, height: box.height };
      });
      expect(size!.height).toBeLessThanOrEqual(146);
      expect(size!.width).toBeLessThanOrEqual(206);
    }
    // A short, wide viewport previously cropped the alpha helical model.
    await expect
      .poll(() =>
        page.evaluate(() => {
          return ['gfp', 'hemoglobin', 'ubiquitin'].every((model) => {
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
  await expect(frame.locator('img:visible')).toHaveCount(1);
  for (const image of await frame.locator('img:visible').all()) {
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
    await expect(preview(nojs).locator('img:visible')).toHaveCount(1);
    for (const image of await preview(nojs).locator('img:visible').all()) {
      await expect(image).toBeVisible();
      expect(
        await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)
      ).toBeGreaterThan(0);
    }
    await expect(preview(nojs).getByRole('link')).toHaveCount(1);
  } finally {
    await context.close();
  }
});
