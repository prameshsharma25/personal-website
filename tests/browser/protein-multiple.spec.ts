import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { comparisonPdb, transformPoint } from '../../lib/protein-comparison';
import { parseProteinStructure } from '../../lib/protein-input';
const pdb = fs.readFileSync(
  'public/tools/protein-annotations/1LYZ.pdb',
  'utf8'
);
const protein = parseProteinStructure(pdb, 'first.pdb');
const shifted = comparisonPdb(protein, 'A', {
  rotation: [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  translation: [17, -24, 9],
});
const reference = JSON.parse(
  fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
);
const thirdReference = {
  ...reference,
  accession: 'P12345',
  name: 'Third Protein Evidence',
  annotations: reference.annotations.map((a) => ({
    ...a,
    description: `Protein Three: ${a.description}`,
  })),
};
const structure = (text: string, name: string) => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});
const card = (page: Page, n: number) =>
  page.getByRole('group', { name: `Protein ${n} Input`, exact: true });
const sequence = (page: Page) =>
  page.getByLabel('Protein Sequence', { exact: true });
const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Region Annotations' });
async function inspect(page: Page, n: number) {
  await page
    .getByRole('group', { name: 'Protein To Inspect' })
    .getByRole('button', { name: `Inspect Protein ${n}`, exact: true })
    .click();
}
async function report(page: Page, name = 'Download All Comparisons') {
  const download = page.waitForEvent('download');
  await page
    .getByRole(
      'button',
      name === 'Download All Comparisons'
        ? {
            name: /^Download (All Comparisons|Available Comparisons|Comparison Summary)$/,
          }
        : { name, exact: true }
    )
    .click();
  return JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
}
async function add(
  page: Page,
  n: number,
  text = shifted,
  name = `protein-${n}.pdb`
) {
  await page.getByRole('button', { name: 'Add Protein', exact: true }).click();
  await card(page, n)
    .getByLabel(`Protein ${n} Structure`, { exact: true })
    .setInputFiles(structure(text, name));
}
async function pair(page: Page) {
  await page.goto('/tools/protein-annotations');
  await page.getByRole('button', { name: 'Try Lysozyme' }).click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await page
    .getByRole('button', { name: 'Compare Structures', exact: true })
    .click();
  await page
    .getByLabel('Comparison Structure', { exact: true })
    .setInputFiles(structure(pdb, 'second.pdb'));
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
}
async function aligned(page: Page, count: number) {
  await expect(page.locator('[data-multiple-progress]')).toHaveText(
    `${count - 1} Of ${count - 1} Aligned`
  );
  await expect(page.locator('[data-multiple-viewer="ready"]')).toHaveAttribute(
    'data-model-count',
    String(count)
  );
  await expect(page.locator('[data-pair-progress]')).toHaveText(
    `${(count * (count - 1)) / 2} Of ${(count * (count - 1)) / 2} Pair Comparisons Complete`
  );
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/protein-annotations?kind=reference&*', (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).searchParams.get('id') === 'P12345'
          ? thirdReference
          : reference,
    })
  );
  await page.route('**/api/protein-annotations?kind=model&*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill({
      json: {
        text: shifted,
        sequence: protein.chains[0].residues.map((r) => r.letter).join(''),
        url: `https://alphafold.ebi.ac.uk/files/AF-${id}-F1-model_v6.pdb`,
      },
    });
  });
  await page.addInitScript(() => {
    const Native = window.Worker;
    const stats = {
      jobs: [] as string[],
      pairs: [] as {
        primary: string;
        comparison: string;
        chain: string;
        otherChain: string;
        mode: string;
      }[],
      failPair: '',
      delayPair: '',
      empty: false,
      failAll: false,
      running: 0,
      peak: 0,
      fail: '',
      delay: '',
    };
    (window as any).__alignments = stats;
    window.Worker = class extends Native {
      counted = false;
      postMessage(message: any) {
        if (message.primary && message.comparison) {
          stats.jobs.push(message.comparison.name);
          stats.pairs.push({
            primary: message.primary.name,
            comparison: message.comparison.name,
            chain: message.primaryChain,
            otherChain: message.comparisonChain,
            mode: message.mode,
          });
          const pair = `${message.primary.name}|${message.comparison.name}`;
          stats.running++;
          this.counted = true;
          stats.peak = Math.max(stats.peak, stats.running);
          if (
            stats.failAll ||
            message.comparison.name === stats.fail ||
            pair === stats.failPair ||
            stats.empty
          ) {
            queueMicrotask(() =>
              this.dispatchEvent(
                new MessageEvent('message', {
                  data: stats.empty
                    ? null
                    : { error: 'Simulated alignment failure.' },
                })
              )
            );
            return;
          }
          if (
            message.comparison.name === stats.delay ||
            pair === stats.delayPair
          ) {
            setTimeout(() => super.postMessage(message), 1200);
            return;
          }
        }
        super.postMessage(message);
      }
      terminate() {
        if (this.counted) {
          stats.running--;
          this.counted = false;
        }
        super.terminate();
      }
    };
  });
});

test('three real structures share a reference frame, independent annotations, visibility, colors, and downloadable reports', async ({
  page,
}) => {
  const errors: string[] = [],
    uploads: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.postData()?.includes('ATOM'))
      uploads.push(r.url());
  });
  await pair(page);
  await page.getByRole('button', { name: 'Add Protein', exact: true }).click();
  await card(page, 3)
    .getByRole('button', { name: 'UniProt Accession', exact: true })
    .click();
  await card(page, 3)
    .getByLabel('UniProt Accession For Protein 3')
    .fill('P12345');
  await card(page, 3)
    .getByRole('button', { name: 'Load Protein 3', exact: true })
    .click();
  await aligned(page, 3);
  let data = await report(page);
  expect(data.comparisons).toHaveLength(3);
  expect(data.reference.id).toBe('primary');
  expect(
    data.comparisons.every(
      (c) =>
        c.report.metrics.rmsd < 0.01 && c.report.metrics.pairedResidues === 129
    )
  ).toBe(true);
  const third = data.comparisons.find(
    (c) => c.primaryId === 'primary' && c.comparisonId === 'protein-3'
  ).report;
  expect(third.comparisonReference.accession).toBe('P12345');
  await page
    .getByRole('combobox', { name: 'Pair Details', exact: true })
    .selectOption(JSON.stringify(['comparison', 'protein-3']));
  await aligned(page, 3);
  const between = await report(page, 'Download Comparison Report');
  expect(between.reference.accession).toBe('P00698');
  expect(between.comparisonReference.accession).toBe('P12345');
  await page.getByLabel('Alignment Reference').selectOption('primary');
  await aligned(page, 3);
  const moved = parseProteinStructure(shifted, 'third.pdb').chains[0]
    .residues[0].xyz;
  const xyz = transformPoint(moved, third.transform),
    target = protein.chains[0].residues[0].xyz;
  expect(Math.hypot(...xyz.map((n, i) => n - target[i]))).toBeLessThan(0.01);
  await page
    .getByRole('group', { name: 'Structure Visibility' })
    .getByRole('checkbox', { name: /Protein 2/ })
    .uncheck();
  await expect(page.locator('[data-multiple-viewer]')).toHaveAttribute(
    'data-visible-count',
    '2'
  );
  await page
    .getByRole('combobox', { name: 'Color By', exact: true })
    .selectOption('Chainbow');
  await expect(page.locator('[data-multiple-viewer]')).toHaveAttribute(
    'data-color-mode',
    'Chainbow'
  );
  await inspect(page, 3);
  await expect(panel(page)).toContainText('P12345');
  await sequence(page).getByRole('button').nth(34).click();
  await expect(panel(page)).toContainText('Protein Three:');
  await inspect(page, 1);
  await expect(sequence(page).locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(panel(page)).not.toContainText('Protein Three:');
  await inspect(page, 3);
  await expect(sequence(page).locator('[aria-pressed="true"]')).toHaveCount(1);
  await page.getByLabel('Alignment Reference').selectOption('protein-3');
  await aligned(page, 3);
  data = await report(page);
  expect(data.reference.id).toBe('protein-3');
  expect(data.referenceAlignments.map((c) => c.id).sort()).toEqual([
    'comparison',
    'primary',
  ]);
  expect(
    data.referenceAlignments.every(
      (c) =>
        c.report.reference.accession === 'P12345' &&
        c.report.metrics.rmsd < 0.01
    )
  ).toBe(true);
  await page
    .getByRole('combobox', { name: 'Alignment Method', exact: true })
    .selectOption('sequence');
  await aligned(page, 3);
  expect((await report(page)).mode).toBe('sequence');
  const image = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Image', exact: true })
    .click();
  expect(
    fs
      .readFileSync(await (await image).path())
      .subarray(1, 4)
      .toString()
  ).toBe('PNG');
  const jobs = await page.evaluate(
    () => (window as any).__alignments.jobs.length
  );
  await page
    .getByRole('button', { name: 'Annotation View', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Compare Structures', exact: true })
    .click();
  await aligned(page, 3);
  await expect(page.getByLabel('Alignment Reference')).toHaveValue('protein-3');
  expect(
    await page.evaluate(() => (window as any).__alignments.jobs.length)
  ).toBe(jobs);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page
    .getByRole('img', { name: 'Aligned Protein Structures', exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.local/multi-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole('img', { name: 'Aligned Protein Structures', exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.local/multi-desktop.png' });
  expect(errors).toEqual([]);
  expect(uploads).toEqual([]);
});

test('adding and removing proteins reuses completed fits and clearing Protein 3 preserves the first two', async ({
  page,
}) => {
  await pair(page);
  await add(page, 3);
  await aligned(page, 3);
  const before = await page.evaluate(
    () => (window as any).__alignments.jobs.length
  );
  await add(page, 4);
  await aligned(page, 4);
  expect(
    await page.evaluate(() => (window as any).__alignments.jobs.length)
  ).toBe(before + 3);
  await page.getByLabel('Alignment Reference').selectOption('protein-3');
  await aligned(page, 4);
  await inspect(page, 3);
  await page
    .getByRole('button', { name: 'Clear Protein', exact: true })
    .click();
  await expect(card(page, 3)).toHaveCount(0);
  await aligned(page, 3);
  expect((await report(page)).reference.id).toBe('primary');
  await expect(card(page, 1)).toContainText('1LYZ.pdb');
  await expect(card(page, 2)).toContainText('second.pdb');
  const data = await report(page, 'Export Review');
  expect(data.additionalProteins.map((p) => p.id)).toEqual(['protein-4']);
  expect(await page.evaluate(() => (window as any).__alignments.peak)).toBe(1);
});

test('failed and superseded alignments do not overwrite successful results and can be retried', async ({
  page,
}) => {
  await pair(page);
  await add(page, 3);
  await aligned(page, 3);
  await page.evaluate(() => {
    (window as any).__alignments.fail = 'failure.pdb';
  });
  await add(page, 4, shifted, 'failure.pdb');
  await expect(page.locator('[data-multiple-progress]')).toContainText(
    '2 Of 3 Aligned · 1 Could Not Align'
  );
  await expect(page.locator('[data-pair-progress]')).toHaveText(
    '3 Of 6 Pair Comparisons Complete · 3 Could Not Align'
  );
  const data = await report(page);
  expect(data.comparisons).toHaveLength(3);
  expect(data.errors).toHaveLength(3);
  expect(data.errors.every((e) => e.comparisonId === 'protein-4')).toBe(true);
  expect(data.summary.complete).toBe(false);
  await page.evaluate(() => {
    (window as any).__alignments.fail = '';
  });
  await page.getByRole('button', { name: 'Retry Failed Alignments' }).click();
  await aligned(page, 4);
  await page.evaluate(() => {
    (window as any).__alignments.delay = 'old.pdb';
  });
  await card(page, 3)
    .getByLabel('Protein 3 Structure', { exact: true })
    .setInputFiles(structure(shifted, 'old.pdb'));
  await expect(page.locator('[data-multiple-progress]')).toContainText(
    'Protein 3'
  );
  await card(page, 3)
    .getByLabel('Protein 3 Structure', { exact: true })
    .setInputFiles(structure(pdb, 'replacement.pdb'));
  await aligned(page, 4);
  await expect
    .poll(
      async () =>
        (await report(page)).referenceAlignments.find(
          (c) => c.id === 'protein-3'
        ).report.comparison.name
    )
    .toBe('replacement.pdb');
  expect(await page.evaluate(() => (window as any).__alignments.peak)).toBe(1);
});

test('a removed accession request cannot populate another protein and mobile source controls remain usable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await pair(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/api/protein-annotations?kind=model&id=P12345',
    async (route) => {
      await gate;
      await route
        .fulfill({
          json: {
            text: shifted,
            sequence: protein.chains[0].residues.map((r) => r.letter).join(''),
            url: 'https://alphafold.ebi.ac.uk/files/AF-P12345-F1-model_v6.pdb',
          },
        })
        .catch(() => {});
    }
  );
  await page.getByRole('button', { name: 'Add Protein', exact: true }).click();
  await card(page, 3)
    .getByRole('button', { name: 'UniProt Accession', exact: true })
    .click();
  await card(page, 3)
    .getByLabel('UniProt Accession For Protein 3')
    .fill('P12345');
  await card(page, 3)
    .getByRole('button', { name: 'Load Protein 3', exact: true })
    .click();
  await expect(
    card(page, 3).getByRole('button', { name: 'Cancel Loading Protein 3' })
  ).toBeVisible();
  await card(page, 3).getByRole('button', { name: 'Remove Protein 3' }).click();
  release();
  await add(page, 4, pdb, 'kept.pdb');
  await aligned(page, 3);
  await expect(card(page, 3)).toHaveCount(0);
  await expect(card(page, 4)).toContainText('kept.pdb');
  await inspect(page, 4);
  await expect(panel(page)).toContainText('P00698');
  expect(
    (await report(page)).referenceAlignments.map((c) => c.id).sort()
  ).toEqual(['comparison', 'protein-4']);
});

test('real multi-viewer picking selects Protein 3 and visibility preserves the camera and completed work', async ({
  page,
}) => {
  await pair(page);
  await page.evaluate(() => {
    const library = (window as any).$3Dmol,
      create = library.createViewer.bind(library);
    (window as any).$3Dmol = {
      ...library,
      createViewer: (element: HTMLElement, config: object) => {
        const scene = create(element, config);
        if (element.closest('[data-multiple-viewer]'))
          (window as any).__multiScene = scene;
        return scene;
      },
    };
  });
  await add(page, 3, pdb);
  await aligned(page, 3);
  await page.evaluate(() => {
    (window as any).__multiScene.rotate(25, 'y');
    (window as any).__multiScene.render();
  });
  const camera = await page.evaluate(() =>
    (window as any).__multiScene.getView()
  );
  const jobs = await page.evaluate(
    () => (window as any).__alignments.jobs.length
  );
  const visibility = page.getByRole('group', { name: 'Structure Visibility' });
  await visibility.getByRole('checkbox', { name: /Protein 1/ }).uncheck();
  await visibility.getByRole('checkbox', { name: /Protein 2/ }).uncheck();
  expect(
    await page.evaluate(() =>
      [0, 1].every((model) =>
        (window as any).__multiScene
          .selectedAtoms({ model })
          .every((atom) => Object.keys(atom.style).length === 0)
      )
    )
  ).toBe(true);
  expect(
    await page.evaluate(() => (window as any).__multiScene.getView())
  ).toEqual(camera);
  const canvas = page.locator('[data-multiple-viewer] canvas').first();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  let clicked = false;
  for (const x of [0.5, 0.4, 0.6, 0.3, 0.7]) {
    for (const y of [0.5, 0.4, 0.6, 0.3, 0.7]) {
      const point = { x: box.x + box.width * x, y: box.y + box.height * y };
      await page.mouse.move(point.x, point.y);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      );
      const tooltip = page.getByRole('tooltip');
      if (await tooltip.isVisible()) {
        await expect(tooltip).toContainText('Protein 3');
        const number = (await tooltip.innerText()).match(
          /Protein 3 · \w+ (\S+)/
        )[1];
        await page.mouse.click(point.x, point.y);
        await expect(panel(page)).toContainText('Protein 3 · protein-3.pdb');
        const picked = sequence(page).locator('[aria-pressed="true"]');
        await expect(picked).toHaveCount(1);
        await expect(picked).toContainText(number);
        clicked = true;
        break;
      }
    }
    if (clicked) break;
  }
  expect(clicked).toBe(true);
  expect(
    await page.evaluate(() => (window as any).__multiScene.getView())
  ).toEqual(camera);
  expect(
    await page.evaluate(() => (window as any).__alignments.jobs.length)
  ).toBe(jobs);
  await page.setViewportSize({ width: 390, height: 844 });
  const checkboxes = visibility.getByRole('checkbox');
  for (let i = 0; i < (await checkboxes.count()); i++) {
    const size = await checkboxes.nth(i).boundingBox();
    expect(size.width).toBeLessThanOrEqual(24);
    expect(size.height).toBeLessThanOrEqual(24);
  }
  await visibility.scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.local/multi-controls-mobile.png' });
});

const pairValue = (a: string, b: string) => JSON.stringify([a, b]);
const pairSelect = (page: Page) =>
  page.getByRole('combobox', { name: 'Pair Details', exact: true });

test('all three pairs are directly computed and selecting 2 with 3 keeps its overlay, reports, and residue inspection consistent', async ({
  page,
}) => {
  await pair(page);
  await add(page, 3);
  await aligned(page, 3);
  await expect(pairSelect(page).getByRole('option')).toHaveCount(3);
  let data = await report(page);
  expect(data.schema).toBe('multiple-protein-comparison-2.0');
  expect(data.summary).toEqual({
    total: 3,
    completed: 3,
    failed: 0,
    pending: 0,
    complete: true,
  });
  expect(data.comparisons.map((p) => [p.primaryId, p.comparisonId])).toEqual([
    ['primary', 'comparison'],
    ['primary', 'protein-3'],
    ['comparison', 'protein-3'],
  ]);
  expect(
    await page.evaluate(() =>
      (window as any).__alignments.pairs.some(
        (p) => p.primary === 'second.pdb' && p.comparison === 'protein-3.pdb'
      )
    )
  ).toBe(true);
  await pairSelect(page).selectOption(pairValue('comparison', 'protein-3'));
  await aligned(page, 3);
  await expect(page.getByLabel('Alignment Reference')).toHaveValue(
    'comparison'
  );
  await expect(
    page.getByRole('heading', { name: 'Protein 2 And Protein 3', exact: true })
  ).toBeVisible();
  const selected = await report(page, 'Download Comparison Report');
  expect(selected.primary.name).toBe('second.pdb');
  expect(selected.comparison.name).toBe('protein-3.pdb');
  const all = (await report(page)).comparisons.find(
    (p) => p.primaryId === 'comparison' && p.comparisonId === 'protein-3'
  ).report;
  expect(selected.metrics).toEqual(all.metrics);
  expect(selected.transform).toEqual(all.transform);
  await inspect(page, 1);
  await expect(pairSelect(page)).toHaveValue(
    pairValue('comparison', 'protein-3')
  );
  await page
    .getByRole('button', {
      name: 'Inspect Protein 2 In This Pair',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: 'Select Largest Difference', exact: true })
    .click();
  await expect(panel(page)).toContainText('Protein 2 · second.pdb');
  await expect(sequence(page).locator('[aria-pressed="true"]')).toHaveCount(1);
  await page
    .getByRole('button', {
      name: 'Inspect Protein 3 In This Pair',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: 'Select Largest Difference', exact: true })
    .click();
  await expect(panel(page)).toContainText('Protein 3 · protein-3.pdb');
  expect((await report(page, 'Export Review')).comparison.primary.name).toBe(
    'second.pdb'
  );
  // Removing the original Protein 1 must leave a working direct 2/3 comparison.
  await inspect(page, 1);
  await page
    .getByRole('button', { name: 'Clear Protein', exact: true })
    .click();
  await aligned(page, 2);
  await expect(pairSelect(page).getByRole('option')).toHaveCount(1);
  await expect(pairSelect(page)).toHaveValue(
    pairValue('comparison', 'protein-3')
  );
  data = await report(page);
  expect(data.comparisons[0].primaryId).toBe('comparison');
  expect(data.comparisons[0].comparisonId).toBe('protein-3');
  await page.setViewportSize({ width: 390, height: 844 });
  await pairSelect(page).scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({ path: '.local/all-pairs-mobile.png' });
});

test('a failed 2/3 pair remains selectable, exports as failed, and retries without recomputing successful pairs', async ({
  page,
}) => {
  await pair(page);
  await page.evaluate(() => {
    (window as any).__alignments.failPair = 'second.pdb|protein-3.pdb';
  });
  await add(page, 3);
  await expect(page.locator('[data-pair-progress]')).toHaveText(
    '2 Of 3 Pair Comparisons Complete · 1 Could Not Align'
  );
  await expect(pairSelect(page).getByRole('option')).toHaveCount(3);
  await pairSelect(page).selectOption(pairValue('comparison', 'protein-3'));
  await expect(page.locator('[data-pair-state]')).toContainText(
    'Simulated alignment failure'
  );
  await expect(
    page.getByRole('button', {
      name: 'Download Comparison Report',
      exact: true,
    })
  ).toHaveCount(0);
  await expect(page.locator('[data-multiple-progress]')).toHaveText(
    '1 Of 2 Aligned · 1 Could Not Align'
  );
  const data = await report(page);
  expect(data.summary).toEqual({
    total: 3,
    completed: 2,
    failed: 1,
    pending: 0,
    complete: false,
  });
  expect(
    data.pairStates.find((p) => p.id === pairValue('comparison', 'protein-3'))
      .status
  ).toBe('failed');
  expect(data.errors[0].primaryId).toBe('comparison');
  const before = await page.evaluate(
    () => (window as any).__alignments.jobs.length
  );
  await page.evaluate(() => {
    (window as any).__alignments.failPair = '';
  });
  await page
    .getByRole('button', { name: 'Retry Failed Alignments', exact: true })
    .click();
  await aligned(page, 3);
  expect(
    await page.evaluate(() => (window as any).__alignments.jobs.length)
  ).toBe(before + 1);
  await expect(pairSelect(page)).toHaveValue(
    pairValue('comparison', 'protein-3')
  );
  expect(
    (await report(page, 'Download Comparison Report')).comparison.name
  ).toBe('protein-3.pdb');
});

test('four proteins include six pairs; chain changes, replacements, and removal cannot retain stale pair reports', async ({
  page,
}) => {
  await pair(page);
  await add(page, 3);
  await aligned(page, 3);
  // Identical filenames are allowed; stable slot identities determine each pair.
  await add(page, 4, pdb, 'protein-3.pdb');
  await aligned(page, 4);
  await expect(pairSelect(page).getByRole('option')).toHaveCount(6);
  await pairSelect(page).selectOption(pairValue('protein-3', 'protein-4'));
  await aligned(page, 4);
  let data = await report(page, 'Download Comparison Report');
  expect(data.primary.name).toBe('protein-3.pdb');
  expect(data.comparison.name).toBe('protein-3.pdb');
  const chainB = pdb
    .split('\n')
    .filter((line) => line.startsWith('ATOM') || line.startsWith('HETATM'))
    .map((line) => line.slice(0, 21) + 'B' + line.slice(22))
    .join('\n');
  const twoChains =
    pdb
      .split('\n')
      .filter((line) => line.startsWith('ATOM') || line.startsWith('HETATM'))
      .join('\n') +
    '\nTER\n' +
    chainB +
    '\nEND\n';
  await card(page, 4)
    .getByLabel('Protein 4 Structure', { exact: true })
    .setInputFiles(structure(twoChains, 'chains.pdb'));
  await aligned(page, 4);
  const before = await page.evaluate(
    () => (window as any).__alignments.jobs.length
  );
  await card(page, 4)
    .getByRole('combobox', { name: 'Protein 4 Chain', exact: true })
    .selectOption('B');
  await aligned(page, 4);
  data = await report(page, 'Download Comparison Report');
  expect(data.comparison.name).toBe('chains.pdb');
  expect(data.comparison.chain).toBe('B');
  expect(
    await page.evaluate(() => (window as any).__alignments.jobs.length)
  ).toBe(before + 3);
  await page
    .getByRole('combobox', { name: 'Alignment Method', exact: true })
    .selectOption('sequence');
  await aligned(page, 4);
  data = await report(page);
  expect(data.comparisons.every((p) => p.report.mode === 'sequence')).toBe(
    true
  );
  await card(page, 3)
    .getByRole('button', { name: 'Remove Protein 3', exact: true })
    .click();
  await aligned(page, 3);
  await expect(pairSelect(page).getByRole('option')).toHaveCount(3);
  data = await report(page);
  expect(
    data.pairStates.every(
      (p) => p.primary.id !== 'protein-3' && p.comparison.id !== 'protein-3'
    )
  ).toBe(true);
  expect(data.reference.id).toBe('primary');
  expect(await page.evaluate(() => (window as any).__alignments.peak)).toBe(1);
});

test('pending and unreadable worker results remain explicit and can recover', async ({
  page,
}) => {
  await pair(page);
  await page.evaluate(() => {
    (window as any).__alignments.delayPair = 'second.pdb|protein-3.pdb';
  });
  await add(page, 3);
  await expect(page.locator('[data-pair-progress]')).toHaveText(
    '2 Of 3 Pair Comparisons Complete'
  );
  const partial = await report(page);
  expect(partial.summary.pending).toBe(1);
  expect(partial.summary.complete).toBe(false);
  await pairSelect(page).selectOption(pairValue('comparison', 'protein-3'));
  await expect(page.locator('[data-pair-state]')).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Download Comparison Report',
      exact: true,
    })
  ).toHaveCount(0);
  await aligned(page, 3);
  await page.evaluate(() => {
    (window as any).__alignments.empty = true;
  });
  await page
    .getByRole('combobox', { name: 'Alignment Method', exact: true })
    .selectOption('sequence');
  await expect(page.locator('[data-pair-progress]')).toHaveText(
    '0 Of 3 Pair Comparisons Complete · 3 Could Not Align'
  );
  await expect(pairSelect(page).getByRole('option')).toHaveCount(3);
  const failed = await report(page);
  expect(failed.comparisons).toHaveLength(0);
  expect(failed.summary.failed).toBe(3);
  await expect(page.locator('[data-pair-state]')).toContainText(
    'unreadable result'
  );
  await page.evaluate(() => {
    (window as any).__alignments.empty = false;
    (window as any).__alignments.delayPair = '';
  });
  await page
    .getByRole('button', { name: 'Retry Failed Alignments', exact: true })
    .click();
  await aligned(page, 3);
  expect((await report(page)).summary.complete).toBe(true);
});

test('empty slots, a single structure, and nonconsecutive protein numbers never produce self pairs or stale details', async ({
  page,
}) => {
  await pair(page);
  await page.getByRole('button', { name: 'Add Protein', exact: true }).click();
  await aligned(page, 2);
  await expect(pairSelect(page).getByRole('option')).toHaveCount(1);
  await page
    .getByRole('button', { name: 'Remove Comparison', exact: true })
    .click();
  await expect(pairSelect(page)).toHaveCount(0);
  await expect(
    page.getByText('Load at least two structures to compare a pair.', {
      exact: true,
    })
  ).toBeVisible();
  await card(page, 3)
    .getByLabel('Protein 3 Structure', { exact: true })
    .setInputFiles(structure(shifted, 'three.pdb'));
  await aligned(page, 2);
  await expect(pairSelect(page)).toHaveValue(pairValue('primary', 'protein-3'));
  await add(page, 4, pdb, 'four.pdb');
  await aligned(page, 3);
  await pairSelect(page).selectOption(pairValue('protein-3', 'protein-4'));
  await aligned(page, 3);
  await card(page, 4)
    .getByRole('button', { name: 'Remove Protein 4', exact: true })
    .click();
  await aligned(page, 2);
  await expect(pairSelect(page)).toHaveValue(pairValue('primary', 'protein-3'));
  const selected = await report(page, 'Download Comparison Report');
  expect([selected.primary.name, selected.comparison.name].sort()).toEqual([
    '1LYZ.pdb',
    'three.pdb',
  ]);
  expect((await report(page)).summary.total).toBe(1);
});
