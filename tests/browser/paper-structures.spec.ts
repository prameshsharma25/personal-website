import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import type {
  PaperStructures,
  PaperStructure,
} from '../../lib/paper-structures';
const DOI = '10.1016/j.cell.2012.05.042';
const pdb = (id: string) =>
  fs.readFileSync(`public/structures/rfah/${id}-CTD.pdb`, 'utf8');
// Reformat the bundled experimental coordinates as a small mmCIF fixture.
function cif(id: string) {
  const lines = pdb(id)
    .split(/\r?\n/)
    .filter((line) => line.startsWith('ATOM'));
  return (
    'data_example\nloop_\n' +
    [
      'group_PDB',
      'id',
      'type_symbol',
      'auth_atom_id',
      'auth_comp_id',
      'auth_asym_id',
      'auth_seq_id',
      'Cartn_x',
      'Cartn_y',
      'Cartn_z',
    ]
      .map((h) => `_atom_site.${h}`)
      .join('\n') +
    '\n' +
    lines
      .map((l, i) =>
        [
          'ATOM',
          i + 1,
          l.slice(76, 78).trim(),
          l.slice(12, 16).trim(),
          l.slice(17, 20).trim(),
          l.slice(21, 22).trim(),
          l.slice(22, 26).trim(),
          l.slice(30, 38).trim(),
          l.slice(38, 46).trim(),
          l.slice(46, 54).trim(),
        ].join(' ')
      )
      .join('\n') +
    '\n#'
  );
}
const card = (id: string, primary = false): PaperStructure => ({
  id,
  title: `RfaH ${id} Test Record`,
  methods: ['SOLUTION NMR'],
  resolution: null,
  proteins: [
    {
      name: 'RfaH',
      chains: ['A'],
      accessions: ['P0AFW0'],
      organism: 'Escherichia coli',
    },
  ],
  citation: {
    title: 'Structure Citation',
    doi: primary ? DOI : '10.1234/earlier',
    pmid: null,
  },
  relations: [
    {
      kind: primary ? 'primary' : 'mentioned',
      source: primary ? 'RCSB Primary Citation' : 'Europe PMC Full Text Link',
      url: primary
        ? `https://www.rcsb.org/structure/${id}`
        : 'https://europepmc.org/articles/PMC3430373',
    },
  ],
});
const result = (ids = ['2LCL', '2OUG']): PaperStructures => ({
  paper: {
    title: 'RfaH Paper Fixture',
    doi: DOI,
    pmid: '22817892',
    pmcid: 'PMC3430373',
    authors: ['Porter LL'],
    journal: 'Cell',
    year: '2012',
    openAccess: true,
  },
  structures: ids.map((id, i) => card(id, i === 0)),
  totalPrimary: ids.length ? 1 : 0,
  totalMentioned: Math.max(0, ids.length - 1),
  checks: { primary: 'complete', mentions: 'complete' },
  truncated: false,
  unresolved: [],
  warnings: [],
  retrievedAt: '2026-11-29T00:00:00Z',
});
async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/paper-structures?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') === 'paper')
      return route.fulfill({ json: result() });
    const id = params.get('id')!;
    return route.fulfill({
      json: {
        id,
        name: `${id}.cif`,
        text: cif(id === '1ABC' ? '2LCL' : id),
        source: `https://www.rcsb.org/structure/${id}`,
      },
    });
  });
  await page.route('**/api/protein-annotations?kind=reference&*', (route) => {
    return route.fulfill({
      json: JSON.parse(
        fs.readFileSync(
          'tests/fixtures/protein-annotations/P0AFW0.json',
          'utf8'
        )
      ),
    });
  });
}
test.beforeEach(async ({ page }) => {
  await setup(page);
});
async function search(page: Page, id = DOI) {
  await page
    .getByRole('textbox', { name: 'Paper Link Or Identifier' })
    .fill(id);
  await page.getByRole('button', { name: 'Find Structures' }).click();
  await expect(
    page.getByRole('article', { name: 'Paper Details' })
  ).toBeVisible();
}
test('paper links normalize before lookup and PMC links survive a shared page reload', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  for (const [input, id] of [
    ['https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/', 'PMC9134877'],
    ['https://europepmc.org/article/MED/22817892', '22817892'],
    [
      'https://www.nature.com/articles/s41467-023-38519-0?utm_source=test',
      '10.1038/s41467-023-38519-0',
    ],
    [
      'https://www.biorxiv.org/content/10.1101/123456v1.full.pdf',
      '10.1101/123456',
    ],
  ]) {
    const request = page.waitForRequest(
      (req) =>
        req.url().includes('/api/paper-structures?kind=paper') &&
        new URL(req.url()).searchParams.get('id') === id
    );
    await search(page, input);
    await request;
    await expect(page.getByLabel('Paper Link Or Identifier')).toHaveValue(id);
    await expect(page).toHaveURL(new RegExp(`paper=${encodeURIComponent(id)}`));
  }
  await page.goto('/tools/paper-structures?paper=PMC9134877');
  await expect(
    page.getByRole('article', { name: 'Paper Details' })
  ).toBeVisible();
  await expect(page.getByLabel('Paper Link Or Identifier')).toHaveValue(
    'PMC9134877'
  );
  await page.reload();
  await expect(
    page.getByRole('article', { name: 'Paper Details' })
  ).toBeVisible();
  await expect(page.getByLabel('Paper Link Or Identifier')).toHaveValue(
    'PMC9134877'
  );
});
test('PMC only results keep a usable source, retry, and viewer share URL', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?kind=paper&*', (route) => {
    const data = result(['2LCL']);
    data.paper = { ...data.paper, doi: null, pmid: null, pmcid: 'PMC9134877' };
    data.checks.primary = 'not_available';
    data.structures[0].relations = [
      {
        kind: 'mentioned',
        source: 'Europe PMC Full Text Link',
        url: 'https://europepmc.org/articles/PMC9134877',
      },
    ];
    data.warnings = [
      'This PMC record has no DOI or PubMed ID for primary citation matching.',
    ];
    return route.fulfill({ json: data });
  });
  await page.goto('/tools/paper-structures');
  await search(page, 'PMC9134877');
  await expect(
    page.getByRole('link', { name: 'Read The Paper' })
  ).toHaveAttribute(
    'href',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/'
  );
  const retry = page.waitForRequest(
    '**/api/paper-structures?kind=paper&id=PMC9134877'
  );
  await page.getByRole('button', { name: 'Retry Paper Lookup' }).click();
  await retry;
  await page.getByRole('button', { name: 'Open 2LCL In 3D' }).click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await expect(page).toHaveURL(/paper=PMC9134877&pdb=2LCL/);
});
test('paper discovery opens real coordinates and automatically requests reference annotations', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/tools/paper-structures');
  await search(page);
  await expect(page.locator('[data-paper-structure]')).toHaveCount(2);
  await expect(
    page.getByRole('article', { name: 'Paper Details' })
  ).toContainText('Dr. Lauren Porter');
  await page.getByRole('button', { name: 'Open 2LCL In 3D' }).click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await expect(
    page.getByRole('complementary', { name: 'Region Annotations' })
  ).toContainText('Transcription antitermination protein RfaH');
  await expect(
    page.getByRole('button', { name: 'Edit Structures And References' })
  ).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/pdb=2LCL/);
  await expect(
    page.getByRole('img', {
      name: 'Interactive protein structure: 2LCL.cif',
      exact: true,
    })
  ).toBeInViewport({ ratio: 0.9 });
  expect(errors).toEqual([]);
});
test('selected structures compare with linked residue inspection and source export', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await search(page);
  await page.getByLabel('Select 2LCL', { exact: true }).check();
  await page.getByLabel('Select 2OUG', { exact: true }).check();
  await page
    .getByRole('button', { name: 'Compare Selected Structures' })
    .click();
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
  await page
    .getByRole('button', { name: 'Inspect Protein 2', exact: true })
    .click();
  await expect(
    page.getByRole('complementary', { name: 'Region Annotations' })
  ).toContainText('Protein 2');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Source Report' }).click();
  const doc = JSON.parse(
    fs.readFileSync(await (await download).path(), 'utf8')
  );
  expect(doc.schema).toBe('paper-to-structure-1.0');
  expect(doc.openedStructures).toEqual(['2LCL', '2OUG']);
  expect(doc.structures[1].relations[0].kind).toBe('mentioned');
});
test('guided RfaH states render and a shared comparison link restores the walkthrough', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await page
    .getByRole('button', { name: 'Start The RfaH Walkthrough' })
    .click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await expect(page.getByLabel('RfaH Walkthrough')).toContainText(
    'earlier reference structure'
  );
  await page.getByRole('button', { name: '02 The Beta Barrel State' }).click();
  await expect(page).toHaveURL(/step=2/);
  await page.getByRole('button', { name: '03 Compare The Two States' }).click();
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
  await expect(page.getByLabel('RfaH Walkthrough')).toContainText(
    'does not show a measured folding pathway'
  );
  await page.reload();
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '03 Compare The Two States' })
  ).toHaveAttribute('aria-current', 'step');
});
test('deep links restore selected verified structures and reject mismatched IDs', async ({
  page,
}) => {
  await page.goto(
    `/tools/paper-structures?paper=${encodeURIComponent(DOI)}&pdb=2LCL`
  );
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await page.goto(
    `/tools/paper-structures?paper=${encodeURIComponent(DOI)}&pdb=1ABC`
  );
  await expect(page.locator('main [role=alert]')).toContainText(
    'not found among this paper'
  );
  await expect(page.locator('[data-annotation-viewer]')).toHaveCount(0);
});
test('empty results, partial failures and retry have distinct messages', async ({
  page,
}) => {
  let attempts = 0;
  await page.route('**/api/paper-structures?kind=paper&*', (route) => {
    attempts++;
    return route.fulfill({
      json:
        attempts === 1
          ? {
              ...result([]),
              checks: { primary: 'unavailable', mentions: 'complete' },
              warnings: ['Primary citation matching could not be completed.'],
            }
          : result([]),
    });
  });
  await page.goto('/tools/paper-structures');
  await search(page);
  await expect(
    page.getByRole('heading', { name: 'No Structure Links Found' })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry Paper Lookup' }).click();
  await expect(
    page.getByRole('heading', { name: 'No Structure Links Found' })
  ).toBeVisible();
});
test('an interrupted lookup cannot replace a newer paper and invalid input cancels pending work', async ({
  page,
}) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/paper-structures?kind=paper&*', async (route) => {
    const old = new URL(route.request().url()).searchParams.get('id') === '123';
    if (old) await gate;
    const data = result();
    data.paper.title = old ? 'Stale Paper' : 'Current Paper';
    await route.fulfill({ json: data }).catch(() => {});
  });
  await page.goto('/tools/paper-structures');
  await page.getByLabel('Paper Link Or Identifier').fill('123');
  const started = page.waitForRequest(
    '**/api/paper-structures?kind=paper&id=123'
  );
  await page.getByRole('button', { name: 'Find Structures' }).click();
  await started;
  await page.getByLabel('Paper Link Or Identifier').fill('invalid');
  await page.getByRole('button', { name: 'Find Structures' }).click();
  await expect(page.locator('main [role=alert]')).toContainText('Enter a DOI');
  await search(page);
  release();
  await expect(
    page.getByRole('article', { name: 'Paper Details' })
  ).toContainText('Current Paper');
  await expect(page.getByText('Stale Paper')).toHaveCount(0);
});
test('structure download failure preserves the working viewer', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await search(page);
  await page.getByRole('button', { name: 'Open 2LCL In 3D' }).click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await page.route('**/api/paper-structures?kind=structure&id=2OUG', (route) =>
    route.fulfill({
      status: 413,
      json: { error: 'The public record exceeds this tool’s size limit.' },
    })
  );
  await page.getByRole('button', { name: 'Open 2OUG In 3D' }).click();
  await expect(page.locator('main [role=alert]')).toContainText(
    'previous workspace has been kept'
  );
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  await expect(page).toHaveURL(/pdb=2LCL/);
});
test('filters and the six structure selection limit are explicit', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({
      json: result(['2LCL', '2OUG', '1ABC', '1ABD', '1ABE', '1ABF', '1ABG']),
    })
  );
  await page.goto('/tools/paper-structures');
  await search(page);
  for (const id of ['2LCL', '2OUG', '1ABC', '1ABD', '1ABE', '1ABF'])
    await page.getByLabel(`Select ${id}`, { exact: true }).check();
  await expect(page.getByLabel('Select 1ABG', { exact: true })).toBeDisabled();
  await page
    .getByRole('button', { name: 'Full Text Only', exact: true })
    .click();
  await expect(page.locator('[data-paper-structure="2LCL"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear Selection' }).click();
  await expect(page.getByLabel('Select 1ABG', { exact: true })).toBeEnabled();
});
test('mobile controls, paper cards and structure viewer fit without page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/paper-structures');
  await search(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1
    )
  ).toBe(true);
  await page.getByRole('button', { name: 'Open 2LCL In 3D' }).click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1
    )
  ).toBe(true);
});
test('tools listing and sitemap expose the new route', async ({
  page,
  request,
}) => {
  await page.goto('/tools');
  await expect(
    page.getByRole('link', { name: 'Explore A Paper' })
  ).toHaveAttribute('href', '/tools/paper-structures');
  expect(await (await request.get('/sitemap.xml')).text()).toContain(
    '/tools/paper-structures</loc>'
  );
});

test('three paper structures initialize every comparison slot and its annotations', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({ json: result(['2LCL', '2OUG', '1ABC']) })
  );
  await page.goto('/tools/paper-structures');
  await search(page);
  for (const id of ['2LCL', '2OUG', '1ABC'])
    await page.getByLabel(`Select ${id}`, { exact: true }).check();
  await page
    .getByRole('button', { name: 'Compare Selected Structures' })
    .click();
  await expect(page.locator('[data-multiple-viewer="ready"]')).toBeVisible();
  await page
    .getByRole('group', { name: 'Protein To Inspect', exact: true })
    .getByRole('button', { name: 'Inspect Protein 3', exact: true })
    .click();
  await expect(
    page.getByRole('complementary', { name: 'Region Annotations' })
  ).toContainText('Protein 3');
  await expect(
    page.getByRole('complementary', { name: 'Region Annotations' })
  ).toContainText('Transcription antitermination protein RfaH');
});
