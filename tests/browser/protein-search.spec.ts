import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { parseProteinStructure } from '../../lib/protein-input';
const pdb = fs.readFileSync(
  'public/tools/protein-annotations/1LYZ.pdb',
  'utf8'
);
const reference = JSON.parse(
  fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
);
const matches = [
  {
    accession: 'P61626',
    entry: 'LYSC_HUMAN',
    name: 'Lysozyme C',
    genes: ['LYZ'],
    organism: 'Homo sapiens (Human)',
    length: 148,
    reviewed: true,
  },
  {
    accession: 'P00698',
    entry: 'LYSC_CHICK',
    name: 'Lysozyme C',
    genes: ['LYZ'],
    organism: 'Gallus gallus (Chicken)',
    length: 147,
    reviewed: true,
  },
];
const source = (page: Page, slot: number) =>
  page.getByRole('group', { name: `Protein ${slot} Source`, exact: true });
const field = (page: Page, slot: number) =>
  page.getByRole('combobox', {
    name: `UniProt Accession For Protein ${slot}`,
    exact: true,
  });
const card = (page: Page, slot: number) =>
  page.getByRole('group', { name: `Protein ${slot} Input`, exact: true });
async function chooseSource(page: Page, slot: number) {
  await source(page, slot)
    .getByRole('button', { name: 'UniProt Accession', exact: true })
    .click();
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/protein-annotations?kind=search&*', (route) =>
    route.fulfill({ json: { results: matches } })
  );
  await page.route('**/api/protein-annotations?kind=model&*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill({
      json: {
        text: pdb,
        sequence: parseProteinStructure(pdb, 'model.pdb')
          .chains[0].residues.map((r) => r.letter)
          .join(''),
        url: `https://alphafold.ebi.ac.uk/files/AF-${id}-F1-model_v6.pdb`,
      },
    });
  });
  await page.route('**/api/protein-annotations?kind=reference&*', (route) =>
    route.fulfill({ json: reference })
  );
});

test('descriptor search shows identifying details, supports keyboard selection, and loads only the chosen accession', async ({
  page,
}) => {
  const loads: string[] = [],
    errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('kind=model')) loads.push(r.url());
  });
  await page.goto('/tools/protein-annotations');
  await chooseSource(page, 1);
  await field(page, 1).fill('lysozyme');
  await expect(
    page
      .getByRole('listbox', { name: 'UniProt Search Results' })
      .getByRole('option')
  ).toHaveCount(2);
  await expect(
    page
      .getByRole('listbox', { name: 'UniProt Search Results' })
      .getByRole('option')
      .first()
  ).toContainText('Homo sapiens (Human)');
  await expect(
    page
      .getByRole('listbox', { name: 'UniProt Search Results' })
      .getByRole('option')
      .last()
  ).toContainText('147 Residues');
  await field(page, 1).press('ArrowDown');
  await field(page, 1).press('ArrowDown');
  await expect(
    page
      .getByRole('listbox', { name: 'UniProt Search Results' })
      .getByRole('option')
      .last()
  ).toHaveAttribute('aria-selected', 'true');
  await field(page, 1).press('Enter');
  await expect(field(page, 1)).toHaveValue('P00698');
  await expect(field(page, 1)).toHaveAttribute('aria-expanded', 'false');
  expect(loads).toEqual([]);
  await page
    .getByRole('button', { name: 'Load Protein 1', exact: true })
    .click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await expect(
    page.getByRole('complementary', { name: 'Region Annotations' })
  ).toContainText('P00698');
  expect(loads).toHaveLength(1);
  expect(loads[0]).toContain('id=P00698');
  expect(errors).toEqual([]);
});

test('older searches cannot replace new results and all comparison slots keep independent choices', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route(
    '**/api/protein-annotations?kind=search&q=old',
    async (route) => {
      await gate;
      await route
        .fulfill({ json: { results: [{ ...matches[0], name: 'Old Result' }] } })
        .catch(() => {});
    }
  );
  await page.goto('/tools/protein-annotations');
  await page
    .getByRole('button', { name: 'Compare Structures', exact: true })
    .click();
  await chooseSource(page, 1);
  const pending = page.waitForRequest(
    '**/api/protein-annotations?kind=search&q=old'
  );
  await field(page, 1).fill('old');
  await pending;
  await field(page, 1).fill('lysozyme');
  await expect(card(page, 1).getByRole('option')).toHaveCount(2);
  release();
  await card(page, 1).getByRole('option').last().click();
  await expect(field(page, 1)).toHaveValue('P00698');
  await chooseSource(page, 2);
  await field(page, 2).fill('human');
  await card(page, 2).getByRole('option').first().click();
  await expect(field(page, 2)).toHaveValue('P61626');
  await expect(field(page, 1)).toHaveValue('P00698');
  await page.getByRole('button', { name: 'Add Protein', exact: true }).click();
  await chooseSource(page, 3);
  await field(page, 3).fill('chicken');
  await card(page, 3).getByRole('option').last().click();
  await expect(field(page, 3)).toHaveValue('P00698');
  await field(page, 3).click();
  await expect(card(page, 3).getByRole('option')).toHaveCount(2);
  await field(page, 3).press('Escape');
  await expect(field(page, 3)).toHaveAttribute('aria-expanded', 'false');
  await source(page, 3)
    .getByRole('button', { name: 'Upload File', exact: true })
    .click();
  await expect(card(page, 3).getByRole('listbox')).toHaveCount(0);
  await chooseSource(page, 3);
  await expect(field(page, 3)).toHaveValue('P00698');
  await expect(page.getByText('Old Result', { exact: true })).toHaveCount(0);
});

test('reference annotations also offer search without replacing the uploaded structure', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('kind=reference')) calls.push(r.url());
  });
  await page.goto('/tools/protein-annotations');
  await page.getByRole('button', { name: 'Try Lysozyme', exact: true }).click();
  await page
    .locator('summary')
    .filter({ hasText: /^Reference Annotations$/ })
    .click();
  const input = page.getByRole('combobox', {
    name: 'UniProt Accession',
    exact: true,
  });
  await input.fill('chicken lysozyme');
  await page
    .getByRole('listbox', { name: 'UniProt Search Results' })
    .getByRole('option')
    .last()
    .click();
  await expect(input).toHaveValue('P00698');
  await page
    .getByRole('button', { name: 'Load Annotations', exact: true })
    .click();
  await expect(page.getByLabel('Loaded Protein And Reference')).toContainText(
    '1LYZ.pdb'
  );
  await expect(page.getByLabel('Loaded Protein And Reference')).toContainText(
    'P00698'
  );
  expect(calls.some((url) => url.includes('id=P00698'))).toBe(true);
});

test('search handles empty and unavailable results, retries, fits mobile, and retains direct accession loading', async ({
  page,
}) => {
  let fail = true;
  await page.route('**/api/protein-annotations?kind=search&q=none', (route) =>
    route.fulfill({ json: { results: [] } })
  );
  await page.route('**/api/protein-annotations?kind=search&q=retry', (route) =>
    fail
      ? route.fulfill({ status: 502, json: { error: 'Search unavailable.' } })
      : route.fulfill({ json: { results: matches } })
  );
  await page.goto('/tools/protein-annotations');
  await chooseSource(page, 1);
  await field(page, 1).fill('none');
  await expect(
    page.getByRole('status').filter({ hasText: 'No Matches Found' })
  ).toBeVisible();
  await field(page, 1).fill('retry');
  await expect(
    page
      .getByRole('form', { name: 'Load Protein 1 From UniProt' })
      .getByRole('alert')
  ).toContainText('Search unavailable.');
  fail = false;
  await page.getByRole('button', { name: 'Retry Search', exact: true }).click();
  await expect(
    page
      .getByRole('listbox', { name: 'UniProt Search Results' })
      .getByRole('option')
  ).toHaveCount(2);
  for (const [name, width] of [
    ['desktop', 1440],
    ['mobile', 390],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('listbox').scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    await page.screenshot({ path: `.local/search-${name}.png` });
  }
  await field(page, 1).fill('p00698');
  await field(page, 1).press('Enter');
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
});

test('descriptive searches wait 150 ms after the last edit while complete accessions start without advancing the clock', async ({
  page,
}) => {
  const queries: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/protein-annotations' &&
      url.searchParams.get('kind') === 'search'
    )
      queries.push(url.searchParams.get('q')!);
  });
  await page.goto('/tools/protein-annotations');
  await chooseSource(page, 1);
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await field(page, 1).fill('lyso');
  await page.clock.runFor(149);
  expect(queries).toEqual([]);
  await field(page, 1).fill('lysozyme');
  await page.clock.runFor(149);
  expect(queries).toEqual([]);
  await page.clock.runFor(1);
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2);
  expect(queries).toEqual(['lysozyme']);
  await field(page, 1).fill('q96ae4');
  await expect.poll(() => queries).toEqual(['lysozyme', 'q96ae4']);
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2);
});

test('fresh cached searches reopen and transfer between protein inputs without a timer or another request', async ({
  page,
}) => {
  const queries: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/protein-annotations' &&
      url.searchParams.get('kind') === 'search'
    )
      queries.push(url.searchParams.get('q')!);
  });
  await page.goto('/tools/protein-annotations');
  await page
    .getByRole('button', { name: 'Compare Structures', exact: true })
    .click();
  await chooseSource(page, 1);
  await field(page, 1).fill('lysozyme human');
  await expect(
    card(page, 1).getByRole('listbox').getByRole('option')
  ).toHaveCount(2);
  await field(page, 1).press('Escape');
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await field(page, 1).press('ArrowDown');
  await expect(
    card(page, 1).getByRole('listbox').getByRole('option')
  ).toHaveCount(2);
  await chooseSource(page, 2);
  await field(page, 2).fill('LYSOZYME   HUMAN');
  await expect(
    card(page, 2).getByRole('listbox').getByRole('option')
  ).toHaveCount(2);
  expect(queries).toEqual(['lysozyme human']);
  await card(page, 2).getByRole('listbox').getByRole('option').last().click();
  await expect(field(page, 2)).toHaveValue('P00698');
  await expect(field(page, 1)).toHaveValue('lysozyme human');
  // The local cache expires without keeping outdated suggestions indefinitely.
  await page.clock.runFor(300001);
  await field(page, 1).click();
  await expect(
    card(page, 1).getByRole('listbox').getByRole('option')
  ).toHaveCount(0);
  await page.clock.runFor(150);
  await expect(
    card(page, 1).getByRole('listbox').getByRole('option')
  ).toHaveCount(2);
  expect(queries).toEqual(['lysozyme human', 'lysozyme human']);
});
