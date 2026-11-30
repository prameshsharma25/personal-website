import { cifEnsemble } from '../fixtures/cif-ensemble';
import { natureHtml, NATURE_DOI, NATURE_URL, NATURE_IMAGE } from '../fixtures/nature-article';
import { readNatureArticle } from '../../lib/nature-paper';
import { readPmcArticle } from '../../lib/pmc-paper';
import { verifyReading } from '../../lib/paper-reader';
import { pmcXml, PMC_ID, PMC_DOI, PMC_URL } from '../fixtures/pmc-article';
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
function cif(id: string, coordinates = pdb(id)) {
  const lines = coordinates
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
const card = (id: string): PaperStructure => ({
  id,
  title: `RfaH ${id} Archive Record`,
  methods: ['SOLUTION NMR'],
  resolution: null,
  proteins: [],
  citation: { title: 'RfaH', doi: DOI, pmid: null },
  relations: [
    {
      kind: 'mentioned',
      source: 'Europe PMC Article Reference',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/',
    },
  ],
});
const result = (): PaperStructures => ({
  paper: {
    title: 'RfaH Reading Fixture',
    doi: DOI,
    pmid: '22817892',
    pmcid: 'PMC3430373',
    authors: ['Porter LL'],
    journal: 'Cell',
    year: '2012',
    openAccess: true,
  },
  structures: [card('2LCL'), card('2OUG')],
  totalPrimary: 0,
  totalMentioned: 2,
  checks: { primary: 'complete', mentions: 'complete' },
  truncated: false,
  unresolved: [],
  warnings: [],
  retrievedAt: '2026-11-29T00:00:00Z',
  reading: {
    status: 'full_text',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/',
    license: {
      text: 'Creative Commons Attribution',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    },
    truncated: false,
    notes: [],
    blocks: [
      {
        id: 'passage-1',
        kind: 'heading',
        text: 'Results',
        section: 'Results',
        sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/#results',
        mentions: [],
      },
      {
        id: 'passage-2',
        kind: 'paragraph',
        text: 'Structure 2LCL illustrates the isolated domain.',
        section: 'Results',
        sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/#p1',
        mentions: [
          { id: '2LCL', start: 10, end: 14, evidence: 'archive_link' },
        ],
      },
      {
        id: 'passage-3',
        kind: 'paragraph',
        text: 'Structure 2OUG shows the earlier conformation.',
        section: 'Results',
        sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/#p2',
        mentions: [{ id: '2OUG', start: 10, end: 14, evidence: 'pdb_label' }],
      },
      {
        id: 'passage-4',
        kind: 'caption',
        text: 'Figure 1: Structure 2LCL is shown in context.',
        section: 'Results',
        sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/#fig1',
        mentions: [{ id: '2LCL', start: 20, end: 24, evidence: 'verified_id' }],
      },
    ],
  },
});
async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/paper-structures?*', (route) => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get('kind') === 'paper') return route.fulfill({ json: result() });
    const id = p.get('id')!;
    return route.fulfill({
      json: {
        id,
        name: `${id}.cif`,
        text: cif(id),
        source: `https://www.rcsb.org/structure/${id}`,
      },
    });
  });
}
test.beforeEach(async ({ page }) => {
  // Reader tests must not download real model weights when opening a structure.
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    class EmptyInsightsWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      stopped = false;
      terminate() { this.stopped = true; }
      postMessage(data: { type: string; id?: string }) {
        setTimeout(() => {
          if (this.stopped) return;
          if (data.type === 'load') this.onmessage?.({ data: { type: 'loaded', runtime: 'wasm-cpu' } });
          else this.onmessage?.({ data: { type: 'result', id: data.id, text: '{"mentions":[]}', finishReason: 'stop', wallMs: 1 } });
        }, 10);
      }
    }
    window.Worker = function(url: string | URL, options?: WorkerOptions) {
      return String(url).includes('/vendor/paper-ai/') ? new EmptyInsightsWorker() : new NativeWorker(url, options);
    } as unknown as typeof Worker;
  });
  await setup(page);
});
async function read(page: Page, id = DOI) {
  await page.getByLabel('Paper Link Or Identifier').fill(id);
  await page
    .getByRole('button', { name: 'Read Publication', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
}
const passage = (page: Page, id = 'passage-2') =>
  page.locator(`[data-passage="${id}"]`);
const companion = (page: Page) =>
  page.getByRole('complementary', { name: 'Structure Reading Companion' });

for (const mobile of [false, true]) {
  test(`recovered PMC text opens structures and returns to its passage on ${mobile ? 'mobile' : 'desktop'}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const data = result();
    data.paper = { ...data.paper, title: 'PMC Recovery Fixture', doi: PMC_DOI, pmcid: PMC_ID };
    data.reading = verifyReading(readPmcArticle(pmcXml().replaceAll('1J9O', '2LCL').replaceAll('2JP1', '2OUG'), PMC_ID, PMC_DOI)!, ['2LCL', '2OUG']);
    await page.route('**/api/paper-structures?kind=paper&*', route => route.fulfill({ json: data }));
    await page.goto('/tools/paper-structures');
    await read(page, PMC_URL);
    await expect(page.getByText('Full Text Is Not Available Here', { exact: true })).toHaveCount(0);
    const article = page.getByRole('article', { name: 'Publication Text' });
    await expect(article).toContainText('Pro-form PDB ID: 8URV; Mature: 3WO2.');
    await article.getByRole('button', { name: 'View 2LCL In 3D', exact: true }).click();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await expect(companion(page).getByRole('link', { name: 'Original Passage', exact: false })).toHaveAttribute('href', PMC_URL + '#states');
    await companion(page).getByRole('button', { name: 'Return To Passage', exact: true }).click();
    await expect(article.getByRole('button', { name: 'View 2LCL In 3D', exact: true })).toBeInViewport();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  test(`Nature publisher text supports figures, inline structure inspection and source links on ${mobile ? 'mobile' : 'desktop'}`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const data = result();
    data.paper = { ...data.paper, title: 'Nature Reading Fixture', doi: NATURE_DOI, pmcid: null, journal: 'Nature Communications' };
    data.reading = readNatureArticle(natureHtml(), NATURE_DOI)!;
    await page.route('**/api/paper-structures?kind=paper&*', (route) => route.fulfill({ json: data }));
    await page.route(NATURE_IMAGE, (route) => route.fulfill({ contentType: 'image/webp', body: fs.readFileSync('public/images/projects/rfah-2oug.webp') }));
    await page.goto('/tools/paper-structures');
    await read(page, NATURE_URL);
    const article = page.getByRole('article', { name: 'Publication Text' });
    await expect(article).toContainText('An abstract about protein conformations.');
    await expect(article).toContainText('The deposited coordinates');
    const enlarge = article.getByRole('button', { name: 'Enlarge Fig. 1', exact: true });
    await enlarge.click();
    const dialog = page.getByRole('dialog', { name: 'Fig. 1', exact: true });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    const first = article.getByRole('button', { name: 'View 2OUG In 3D', exact: true }).first();
    await expect(first).toContainText('the helical structure');
    await first.click();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await expect(companion(page).getByLabel('Selected Paper Passage')).toContainText('the helical structure');
    await expect(companion(page).getByRole('link', { name: 'Original Passage', exact: false })).toHaveAttribute('href', `${NATURE_URL}#p1`);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('refresh keeps the PMC record, retrieves fresh text, and restores a moved passage and structure', async ({
  page,
}) => {
  const requests: URLSearchParams[] = [];
  await page.route('**/api/paper-structures?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') !== 'paper') return route.fallback();
    requests.push(params);
    const value = result();
    if (params.get('refresh') === '1') {
      await new Promise((resolve) => setTimeout(resolve, 250));
      value.paper.title = 'Refreshed Full Paper';
      value.reading!.blocks[1].id = 'passage-20';
    }
    return route.fulfill({ json: value });
  });
  await page.goto('/tools/paper-structures');
  await read(page, 'PMC3430373');
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(page).toHaveURL(/paper=PMC3430373/);
  await page
    .getByRole('button', { name: 'Refresh Paper', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Refreshing Paper…' })
  ).toBeDisabled();
  await expect(
    page.getByText('Paper Refreshed.', { exact: true })
  ).toBeVisible();
  expect(requests.at(-1)!.get('refresh')).toBe('1');
  expect(requests.at(-1)!.get('id')).toBe('PMC3430373');
  await expect(
    page.getByRole('heading', { name: 'Refreshed Full Paper' })
  ).toBeVisible();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 2LCL illustrates the isolated domain.'
  );
  await expect(page).toHaveURL(/passage=passage-20/);
});

for (const scenario of ['failure', 'abstract', 'cancel']) {
  test(`refresh ${scenario} preserves the current full paper and selected structure`, async ({
    page,
  }) => {
    await page.goto('/tools/paper-structures');
    await read(page);
    await passage(page)
      .getByRole('button', { name: 'View 2LCL In 3D' })
      .click();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await page.route('**/api/paper-structures?*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('refresh') !== '1')
        return route.fallback();
      if (scenario === 'failure')
        return route.fulfill({
          status: 502,
          json: { error: 'Archive temporarily unavailable.' },
        });
      const value = result();
      value.paper.title = 'Do Not Replace The Open Paper';
      value.reading!.status = 'abstract';
      value.reading!.blocks = [];
      if (scenario === 'cancel')
        await new Promise((resolve) => setTimeout(resolve, 700));
      return route.fulfill({ json: value });
    });
    await page
      .getByRole('button', { name: 'Refresh Paper', exact: true })
      .click();
    if (scenario === 'cancel') {
      await page.getByRole('button', { name: 'Cancel Refresh' }).click();
      await page.waitForTimeout(900);
    } else if (scenario === 'failure')
      await expect(page.getByRole('region', { name: 'Interactive Publication Viewer', exact: true }).getByRole('alert')).toContainText(
        'Your current paper is still open.'
      );
    else
      await expect(
        page.getByText(/The archive did not return the full text this time/)
      ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'RfaH Reading Fixture' })
    ).toBeVisible();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
      'Structure 2LCL illustrates the isolated domain.'
    );
    await expect(
      page.getByRole('button', { name: 'Refresh Paper', exact: true })
    ).toBeEnabled();
  });
}

test('refresh explicitly reports an unchanged abstract instead of silently reopening it', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?*', (route) => {
    const value = result();
    value.reading!.status = 'abstract';
    value.structures = [];
    value.reading!.blocks = [
      {
        ...value.reading!.blocks[1],
        id: 'abstract',
        text: 'Only the abstract is available.',
        mentions: [],
      },
    ];
    return route.fulfill({ json: value });
  });
  await page.goto('/tools/paper-structures');
  await read(page);
  await page
    .getByRole('button', { name: 'Refresh Paper', exact: true })
    .click();
  await expect(
    page.getByText(
      'Paper Refreshed. Full text is not currently available from the archive.',
      { exact: true }
    )
  ).toBeVisible();
  await expect(
    page.getByText('Abstract Reading View', { exact: true })
  ).toBeVisible();
});

test('refresh drops a removed structure without restoring a stale passage', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await page.route('**/api/paper-structures?*', (route) => {
    const value = result();
    value.structures = [];
    value.reading!.blocks = value.reading!.blocks.map((b) => ({
      ...b,
      mentions: [],
    }));
    return route.fulfill({ json: value });
  });
  await page
    .getByRole('button', { name: 'Refresh Paper', exact: true })
    .click();
  await expect(
    page.getByText('Paper Refreshed.', { exact: true })
  ).toBeVisible();
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  await expect(page).not.toHaveURL(/pdb=/);
  await expect(page.getByRole('region', { name: 'Interactive Publication Viewer', exact: true }).getByRole('alert')).toHaveCount(0);
});

async function setupInsights(page: Page, scenario = 'success', controlled = false, openTab = true, openStructure = true, paperReady?: Promise<void>) {
  await page.addInitScript(
    ({ scenario, controlled }) => {
      const NativeWorker = window.Worker;
      const messages: Array<() => void> = [];
      const deliver = (callback: () => void, delay: number) =>
        controlled ? messages.push(callback) : setTimeout(callback, delay);
      window.addEventListener('advance-insights', () => messages.shift()?.());
      const log = {
        started: 0,
        stopped: 0,
        runtime: '',
        requested: [] as string[],
        inferences: [] as Array<{ id: number | string; maxTokens?: number; runtime: string }>,
      };
      (window as unknown as { insightsLog: typeof log }).insightsLog = log;
      class LocalWorker {
        runtime = '';
        requestId: string | number | undefined;
        onmessage: ((event: { data: unknown }) => void) | null = null;
        onerror: (() => void) | null = null;
        constructor() {
          log.started++;
          window.addEventListener('insights-generation', () => this.onmessage?.({
            data: { type: 'generation', id: this.requestId, outputTokens: 100 },
          }));
        }
        terminate() {
          log.stopped++;
        }
        postMessage(data: {
          type: string;
          id?: number | string;
          runtime?: string;
          passage?: string;
          maxTokens?: number;
        }) {
          if (data.type === 'load') {
            log.requested.push(data.runtime!);
            this.runtime =
              scenario === 'no-gpu' || scenario === 'truncated-cpu' || data.runtime === 'wasm-cpu'
                ? 'wasm-cpu'
                : 'webllm-gpu';
            log.runtime = this.runtime;
            const notifyRuntime = () => this.onmessage?.({
              data: {
                type: 'runtime',
                runtime: this.runtime,
                reason:
                  this.runtime === 'wasm-cpu'
                    ? 'WebGPU is unavailable. Using CPU on this device.'
                    : 'Using GPU on this device.',
              },
            });
            if (controlled) deliver(notifyRuntime, 0);
            else notifyRuntime();
            deliver(() => {
              const failed =
                scenario === 'error' ||
                (scenario === 'gpu-load-failure' &&
                  this.runtime === 'webllm-gpu');
              this.onmessage?.({
                data: failed
                  ? {
                      type: 'error',
                      runtime: this.runtime,
                      error: 'Model initialization failed.',
                    }
                  : { type: 'loaded', runtime: this.runtime },
              });
            }, 20);
          } else {
            this.requestId = data.id;
            log.inferences.push({ id: data.id!, maxTokens: data.maxTokens, runtime: this.runtime });
            if (
              (scenario === 'gpu-infer-failure' ||
                scenario === 'cancel-fallback') &&
              this.runtime === 'webllm-gpu'
            ) {
              this.onmessage?.({
                data: {
                  type: 'error',
                  runtime: this.runtime,
                  error: 'GPU device lost.',
                },
              });
              // The old GPU worker must never overwrite a newer CPU result.
              deliver(
                () =>
                  this.onmessage?.({
                    data: {
                      type: 'result',
                      id: data.id,
                      text: '{"mentions":[]}',
                      wallMs: 99999,
                      finishReason: 'stop',
                    },
                  }),
                250
              );
              return;
            }
            const text =
              scenario === 'malformed'
                ? 'invalid json'
                : JSON.stringify({
                    changes: scenario.startsWith('change-') ? [{
                      protein: scenario === 'change-other-protein' ? 'KaiB' : 'Lysozyme',
                      site: scenario === 'change-no-site' ? '' : '53',
                      description: 'loses a close contact',
                      evidence: scenario === 'change-bad-quote' ? 'Lysozyme residue 53 binds more strongly.' : data.passage,
                      referenceId: scenario === 'change-no-reference' ? '' : '1LYZ',
                      referenceKind: scenario === 'change-no-reference' ? 'unspecified' : 'native',
                      referenceEvidence: scenario === 'change-no-reference' ? '' : 'Native Lysozyme (1LYZ) was the reference.',
                    }] : [],
                    mentions:
                      scenario === 'empty' || scenario === 'change-no-site'
                        ? []
                        : [
                            {
                              protein: 'Lysozyme',
                              site: scenario === 'site-label' ? 'b2b3.12' : '53',
                              evidence:
                                scenario === 'unsupported'
                                  ? 'Lysozyme residue 53 was mutated.'
                                  : data.passage,
                            },
                          ],
                  });
            const truncated = scenario.startsWith('truncated');
            // Deliberately emit after termination to exercise stale response guards.
            deliver(
              () => {
                this.onmessage?.({
                  data: {
                    type: 'result',
                    id: data.id,
                    text: truncated ? '{"mentions":[' : text,
                    wallMs: 250,
                    finishReason: truncated ? 'length' : 'stop',
                  },
                });
                if (truncated && scenario === 'truncated-late') deliver(() => this.onmessage?.({
                  data: { type: 'result', id: data.id, text: '{"mentions":[]}', wallMs: 99000, finishReason: 'length' },
                }), 50);
              },
              scenario === 'late' || scenario === 'cancel-fallback' ? 800 : 20
            );
          }
        }
      }
      window.Worker = function (url: string | URL, options?: WorkerOptions) {
        return String(url).includes('/vendor/paper-ai/')
          ? new LocalWorker()
          : new NativeWorker(url, options);
      } as unknown as typeof Worker;
    },
    { scenario, controlled }
  );
  const value = result();
  value.structures = [
    {
      ...card('2LCL'),
      proteins: [
        {
          name: 'Lysozyme C',
          chains: ['A'],
          accessions: ['P00698'],
          organism: 'Gallus gallus',
        },
      ],
    },
  ];
  if (scenario === 'multi') value.structures.push({ ...value.structures[0], id: '2OUG' });
  value.reading!.blocks[1].text = 'Lysozyme residue 53 is discussed in 2LCL.';
  value.reading!.blocks[1].mentions = [
    { id: '2LCL', start: 35, end: 39, evidence: 'verified_id' },
  ];
  if (scenario.startsWith('change-')) value.reading!.blocks[1].text =
    scenario === 'change-no-site'
      ? 'Lysozyme in 2LCL loses a close contact. Native Lysozyme (1LYZ) was the reference.'
      : 'Lysozyme residue 53 in 2LCL loses a close contact. Native Lysozyme (1LYZ) was the reference.';
  const start = value.reading!.blocks[1].text.indexOf('2LCL');
  value.reading!.blocks[1].mentions[0].start = start;
  value.reading!.blocks[1].mentions[0].end = start + 4;
  await page.route('**/api/paper-structures?*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') === 'paper' && paperReady) await paperReady;
    return route.fulfill({
      json:
        params.get('kind') === 'paper'
          ? value
          : {
              id: params.get('id')!,
              text: cif(
                params.get('id')!,
                fs.readFileSync(
                  'public/tools/protein-annotations/1LYZ.pdb',
                  'utf8'
                )
              ),
            },
    });
  });
  await page.route('**/api/protein-annotations?*', (route) =>
    route.fulfill({
      json: JSON.parse(
        fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
      ),
    })
  );
  await page.goto('/tools/paper-structures');
  await read(page);
  if (openStructure) await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  const insights = page.getByRole('region', {
    name: 'Experimental Paper Insights',
  });
  if (openTab) {
    await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
    await expect(insights.getByText('Experimental', { exact: true })).toBeVisible();
  }
  return insights;
}

test('model preparation overlaps paper loading and the ready worker is reused by the structure', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const opening = setupInsights(page, 'success', true, true, true, pending);
  await expect(page.getByText('Detecting Processor', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await expect(page.getByText('GPU Loading', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await expect(page.getByText('GPU Ready', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).insightsLog.inferences.length)).toBe(0);
  await expect(page.getByRole('article', { name: 'Publication Text' })).toHaveCount(0);
  release();
  const insights = await opening;
  await expect(insights.getByLabel('Local Processor')).toContainText('GPU Active');
  expect(await page.evaluate(() => (window as any).insightsLog)).toMatchObject({
    started: 1, requested: ['auto'], inferences: [{ maxTokens: 8192 }],
  });
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await expect(insights).toContainText('Analysis Complete');
});

test('stopping preparation leaves the paper usable and a later structure can start a fresh worker', async ({ page }) => {
  await setupInsights(page, 'success', true, false, false);
  await page.getByRole('button', { name: 'Stop Preparing' }).click();
  expect(await page.evaluate(() => (window as any).insightsLog.stopped)).toBe(1);
  // Late messages from the terminated warm worker cannot revive the preparation.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('advance-insights'));
    window.dispatchEvent(new Event('advance-insights'));
  });
  await expect(page.getByText('GPU Ready', { exact: true })).toHaveCount(0);
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  const insights = page.getByRole('region', { name: 'Experimental Paper Insights' });
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  }
  await expect(insights).toContainText('Analysis Complete');
  expect(await page.evaluate(() => (window as any).insightsLog.started)).toBe(2);
});

test('continued generation keeps a slow CPU response alive beyond the old timeout', async ({ page }) => {
  await page.clock.install();
  const insights = await setupInsights(page, 'no-gpu', true);
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await expect(insights.getByLabel('Local Processor')).toContainText('CPU Active');
  for (let i = 0; i < 4; i++) {
    await page.clock.fastForward(110000);
    await page.evaluate(() => window.dispatchEvent(new Event('insights-generation')));
  }
  await expect(insights.getByLabel('Local Processor')).toContainText('CPU Active');
  await expect(insights).toContainText('100 Tokens Generated');
  await page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));
  await expect(insights).toContainText('Analysis Complete');
  expect(await page.evaluate(() => (window as any).insightsLog.started)).toBe(1);
});

test('local insights start in the background and highlights require an explicit click', async ({
  page,
}) => {
  const insights = await setupInsights(page);
  await expect(
    insights.getByText(/AI suggestions may be incomplete or inaccurate/)
  ).toBeVisible();
  await expect(insights.getByLabel('Processing Mode')).toHaveCount(0);
  await expect(
    insights.getByRole('button', { name: 'Highlight 1 Residues' })
  ).toBeEnabled();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await insights.getByRole('button', { name: 'Highlight 1 Residues' }).click();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '1'
  );
  await expect(
    insights.getByRole('button', { name: 'Clear Highlight' })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: 'Annotations', exact: true }).click();
  const reference = page.getByRole('region', { name: 'Structure Annotations' });
  await reference
    .getByRole('button', { name: /UniProt · Active site/ })
    .first()
    .click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  await expect(
    insights.getByRole('button', { name: 'Highlight 1 Residues' })
  ).toHaveAttribute('aria-pressed', 'false');
  await insights.getByRole('button', { name: 'Unload Model' }).click();
  await expect(insights.getByText('Model Stopped And Unloaded')).toBeVisible();
  await expect(insights.getByRole('status', { name: 'Local Processor', exact: true })).toHaveAttribute('data-state', 'standby');
});

type InsightsLog = {
  started: number;
  stopped: number;
  runtime: string;
  requested: string[];
  inferences: Array<{ id: number | string; maxTokens?: number; runtime: string }>;
};
const insightsLog = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { insightsLog: InsightsLog }).insightsLog
  );

const advanceInsights = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event('advance-insights')));

test('companion tabs keep inference running behind annotations and support keyboard navigation', async ({ page }) => {
  const insights = await setupInsights(page, 'success', true, false);
  const annotations = page.getByRole('tab', { name: 'Annotations', exact: true });
  const experimental = page.getByRole('tab', { name: 'Investigate', exact: true });
  await expect(annotations).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Structure Annotations' })).toBeVisible();
  await expect(insights).toBeHidden();
  expect((await insightsLog(page)).started).toBe(1);
  await advanceInsights(page);
  await advanceInsights(page);
  await expect(experimental).toContainText('Analyzing');
  await annotations.focus();
  await page.keyboard.press('ArrowRight');
  await expect(experimental).toBeFocused();
  await expect(insights).toBeVisible();
  await page.keyboard.press('Home');
  await expect(annotations).toBeFocused();
  await advanceInsights(page);
  await expect(experimental).toContainText('Ready');
  expect((await insightsLog(page)).inferences).toHaveLength(1);
  expect((await insightsLog(page)).stopped).toBe(0);
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Investigate', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(annotations).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(experimental).toBeFocused();
  await expect(insights.getByRole('button', { name: 'Highlight 1 Residues' })).toBeEnabled();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute('data-highlighted-residues', '0');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('tablist', { name: 'Structure Details' }).scrollIntoViewIfNeeded();
    const bounds = await page.getByRole('tablist', { name: 'Structure Details' }).boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await companion(page).screenshot({ path: `.local/insights-tabs-${width}.png` });
  }
});

test('completed insights persist through closing, reopening and reloading without repeating inference', async ({ page }) => {
  let insights = await setupInsights(page);
  await expect(insights.getByText('Analysis Complete', { exact: true })).toBeVisible();
  await expect(insights.getByText('Saved On This Device', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close Structure View' }).click();
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.getByRole('tab', { name: 'Investigate', exact: true })).toContainText('Cached');
  expect((await insightsLog(page)).started).toBe(1);
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Investigate', exact: true })).toContainText('Cached');
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  insights = page.getByRole('region', { name: 'Experimental Paper Insights' });
  await expect(insights.getByText('Cached Insights Ready', { exact: true })).toBeVisible();
  await expect(insights.getByText('Processor Standby', { exact: true })).toBeVisible();
  expect((await insightsLog(page)).started).toBe(1); // Paper submission prepares a model, but cached results skip inference.
  expect((await insightsLog(page)).inferences).toHaveLength(0);
  await expect(insights.getByRole('button', { name: 'Highlight 1 Residues' })).toBeEnabled();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute('data-highlighted-residues', '0');
  await insights.getByRole('button', { name: 'Reanalyze Passage', exact: true }).click();
  await expect(insights.getByText('Analysis Complete', { exact: true })).toBeVisible();
  expect((await insightsLog(page)).started).toBe(1);
  await insights.getByRole('button', { name: 'Clear Cached Result', exact: true }).click();
  await expect(insights.getByText('Cached Result Cleared', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('paper-insights-results-v1'))).toBeNull();
});

test('switching proteins cancels stale inference and keeps their caches separate', async ({ page }) => {
  const insights = await setupInsights(page, 'multi', true);
  await advanceInsights(page);
  await advanceInsights(page);
  await passage(page, 'passage-3').getByRole('button', { name: 'View 2OUG In 3D' }).click();
  await expect(page.getByRole('heading', { name: 'PDB 2OUG', exact: true })).toBeVisible();
  await expect.poll(async () => (await insightsLog(page)).started).toBe(2);
  await advanceInsights(page); // Old protein's reply arrives after termination.
  await expect(insights.getByText('Analysis Complete', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('paper-insights-results-v1'))).toBeNull();
  await advanceInsights(page);
  await advanceInsights(page);
  await advanceInsights(page);
  await expect(insights.getByText('Analysis Complete', { exact: true })).toBeVisible();
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect.poll(async () => (await insightsLog(page)).started).toBe(3);
  await advanceInsights(page);
  await advanceInsights(page);
  await advanceInsights(page);
  await expect(insights.getByRole('button', { name: 'Highlight 1 Residues' })).toBeEnabled();
  await passage(page, 'passage-3').getByRole('button', { name: 'View 2OUG In 3D' }).click();
  await expect(insights.getByText('Cached Insights Ready', { exact: true })).toBeVisible();
  expect((await insightsLog(page)).started).toBe(3);
  const keys = await page.evaluate(() => JSON.parse(localStorage.getItem('paper-insights-results-v1')!).map((entry: {key:string}) => JSON.parse(entry.key)[2]));
  expect(keys.sort()).toEqual(['2LCL', '2OUG']);
});

test('blocked browser storage falls back to cached results for the current tab', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'paper-insights-results-v1') throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  const insights = await setupInsights(page);
  await expect(insights.getByText('Cached For This Tab. Browser Storage Is Unavailable.')).toBeVisible();
  await page.getByRole('button', { name: 'Close Structure View' }).click();
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(insights.getByText('Cached Insights Ready', { exact: true })).toBeVisible();
  await expect(insights.getByText('Cached For This Tab', { exact: true })).toBeVisible();
  expect((await insightsLog(page)).started).toBe(1);
});

for (const scenario of ['truncated-gpu', 'truncated-cpu']) {
  test(`maximum response limit handles ${scenario} without a redundant retry`, async ({ page }) => {
    const insights = await setupInsights(page, scenario, true);
    await advanceInsights(page);
    await advanceInsights(page);
    await advanceInsights(page);
    await expect(insights.getByRole('alert')).toContainText('8,192 token response limit');
    await expect(insights.getByRole('button', { name: /Highlight .* Residues/ })).toHaveCount(0);
    const device = scenario === 'truncated-cpu' ? 'CPU' : 'GPU';
    await expect(insights.getByRole('status', { name: 'Local Processor' })).toContainText(`${device} Ready`);
    expect((await insightsLog(page)).inferences.map(i => i.maxTokens)).toEqual([8192]);
    expect((await insightsLog(page)).requested).toEqual(['auto']);
    await expect(insights.getByRole('button', { name: 'Analyze Passage', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem('paper-insights-results-v1'))).toBeNull();
  });
}

for (const scenario of ['success', 'no-gpu', 'gpu-load-failure']) {
  test(`processor dial follows detection, activity and cancellation for ${scenario}`, async ({ page }) => {
    const insights = await setupInsights(page, scenario, true);
    const dial = insights.getByRole('status', { name: 'Local Processor', exact: true });
    await expect(dial).toContainText('Detecting Processor');
    await advanceInsights(page);
    await expect(dial).toContainText(`${scenario === 'no-gpu' ? 'CPU' : 'GPU'} Loading`);
    await advanceInsights(page);
    if (scenario === 'gpu-load-failure') {
      await expect(dial).toContainText('CPU Loading');
      await expect(dial).toHaveAttribute('data-processor', 'cpu');
      await advanceInsights(page);
      await advanceInsights(page);
    }
    const device = scenario === 'success' ? 'GPU' : 'CPU';
    await expect(dial).toContainText(`${device} Active`);
    await expect(dial).toHaveAttribute('data-state', 'active');
    await expect(dial).toHaveAttribute('data-processor', device.toLowerCase());
    const arc = dial.locator('svg circle').last();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await arc.evaluate((e) => getComputedStyle(e).animationName)).not.toBe('none');
    await dial.screenshot({ path: `.local/processor-${scenario}-desktop.png` });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await arc.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    await page.setViewportSize({ width: 390, height: 844 });
    await dial.scrollIntoViewIfNeeded();
    const bounds = await dial.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
    await dial.screenshot({ path: `.local/processor-${scenario}-mobile.png` });
    await advanceInsights(page);
    await expect(dial).toContainText(`${device} Ready`);
    await expect(dial).toHaveAttribute('data-state', 'ready');
    await insights.getByRole('button', { name: 'Reanalyze Passage', exact: true }).click();
    await expect(dial).toContainText(`${device} Active`);
    await insights.getByRole('button', { name: 'Cancel Analysis' }).click();
    await expect(dial).toContainText('Processor Standby');
    await advanceInsights(page);
    await expect(dial).toHaveAttribute('data-state', 'standby');
    await expect(dial).toHaveAttribute('data-processor', 'auto');
  });
}

for (const scenario of [
  'success',
  'no-gpu',
  'gpu-load-failure',
  'gpu-infer-failure',
]) {
  test(`automatic runtime handles ${scenario} and reuses the loaded model`, async ({
    page,
  }) => {
    const insights = await setupInsights(page, scenario);

    await expect(
      insights.getByText('Analysis Complete', { exact: true })
    ).toBeVisible();
    const gpu = scenario === 'success';
    const expectedLoads = scenario.startsWith('gpu-')
      ? ['auto', 'wasm-cpu']
      : ['auto'];
    await expect(
      insights.getByText(new RegExp(`^${gpu ? 'GPU' : 'CPU'} ·`))
    ).toBeVisible();
    expect((await insightsLog(page)).requested).toEqual(expectedLoads);
    expect((await insightsLog(page)).runtime).toBe(
      gpu ? 'webllm-gpu' : 'wasm-cpu'
    );
    if (scenario.startsWith('gpu-'))
      await expect(
        insights.getByText(/Automatically switching to CPU/)
      ).toBeVisible();
    await insights
      .getByRole('button', { name: 'Reanalyze Passage', exact: true })
      .click();
    await expect(
      insights.getByRole('button', { name: 'Highlight 1 Residues' })
    ).toBeEnabled();
    await page.waitForTimeout(350);
    expect((await insightsLog(page)).requested).toEqual(expectedLoads);
    await expect(
      insights.getByRole('button', { name: 'Highlight 1 Residues' })
    ).toBeEnabled();
    await expect(insights.getByText(/99.9 Seconds/)).toHaveCount(0);
  });
}

test('both runtimes failing stops after one CPU retry', async ({ page }) => {
  const insights = await setupInsights(page, 'error');

  await expect(insights.getByRole('alert')).toHaveText(
    'Model initialization failed.'
  );
  await page.waitForTimeout(250);
  expect((await insightsLog(page)).requested).toEqual(['auto', 'wasm-cpu']);
  expect((await insightsLog(page)).stopped).toBe(2);
  await expect(
    insights.getByRole('button', { name: 'Analyze Passage', exact: true })
  ).toBeEnabled();
  await expect(insights.getByRole('status', { name: 'Local Processor', exact: true })).toContainText('Processor Standby');
});

test('cancel during automatic CPU fallback ignores results from both workers', async ({
  page,
}) => {
  const insights = await setupInsights(page, 'cancel-fallback');

  await expect(
    insights.getByText(/Automatically switching to CPU/)
  ).toBeVisible();
  await insights.getByRole('button', { name: 'Cancel Analysis' }).click();
  await page.waitForTimeout(1100);
  expect((await insightsLog(page)).requested).toEqual(['auto', 'wasm-cpu']);
  expect((await insightsLog(page)).stopped).toBe(2);
  await expect(
    insights.getByText('Analysis Complete', { exact: true })
  ).toHaveCount(0);
  await expect(
    insights.getByRole('button', { name: 'Analyze Passage', exact: true })
  ).toBeEnabled();
});

test('changing excerpts cancels inference and ignores late results', async ({
  page,
}) => {
  const insights = await setupInsights(page, 'late');

  await expect(
    insights.getByRole('button', { name: 'Cancel Analysis' })
  ).toBeVisible();
  await insights.getByLabel('Passage Excerpt').fill('Lysozyme residue 53');
  await page.waitForTimeout(1100);
  await expect(
    insights.getByText('Analysis Complete', { exact: true })
  ).toHaveCount(0);
  await expect(
    insights.getByRole('button', { name: 'Analyze Passage', exact: true })
  ).toBeEnabled();
  await insights.getByLabel('Passage Excerpt').fill('Invented source passage.');
  await expect(
    insights.getByRole('button', { name: 'Analyze Passage', exact: true })
  ).toBeDisabled();
});

test('cancel and closing the structure release the model worker', async ({
  page,
}) => {
  const insights = await setupInsights(page, 'late');

  await insights.getByRole('button', { name: 'Cancel Analysis' }).click();
  await page.waitForTimeout(1100);
  await expect(
    insights.getByText('Analysis Complete', { exact: true })
  ).toHaveCount(0);
  await insights
    .getByRole('button', { name: 'Analyze Passage', exact: true })
    .click();
  await page.getByRole('button', { name: 'Close Structure View' }).click();
  await expect(insights).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { insightsLog: { stopped: number } }).insightsLog
          .stopped
    )
  ).toBeGreaterThanOrEqual(2);
});

for (const scenario of ['unsupported', 'site-label', 'empty', 'malformed', 'error']) {
  test(`local insights handle ${scenario} output without applying highlights`, async ({
    page,
  }) => {
    const insights = await setupInsights(page, scenario);

    if (scenario === 'unsupported')
      await expect(
        insights.getByRole('button', { name: 'Highlight Residues' })
      ).toBeDisabled();
    else if (scenario === 'site-label') {
      await expect(insights.getByRole('alert')).toContainText('site labels that cannot be mapped to residue numbers yet');
      await expect(insights.getByText('GPU Ready', { exact: true })).toBeVisible();
      const log = await insightsLog(page);
      expect(log.requested).toEqual(['auto']);
      expect(log.stopped).toBe(0);
    } else if (scenario === 'empty')
      await expect(
        insights.getByText(/No explicit sites were extracted/)
      ).toBeVisible();
    else await expect(insights.getByRole('alert')).toBeVisible();
    await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
      'data-highlighted-residues',
      '0'
    );
    await expect(
      insights.getByRole('button', { name: /^(Reanalyze|Analyze) Passage$/, exact: true })
    ).toBeEnabled();
  });
}
test('publication is the main view and its inline references open real coordinates with the exact passage', async ({
  page,
}) => {
  const errors: string[] = [],
    annotations: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/api/protein-annotations')) annotations.push(r.url());
  });
  await page.goto('/tools/paper-structures');
  await read(page);
  await expect(
    page.getByRole('heading', { name: 'RfaH Reading Fixture' })
  ).toBeVisible();
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 2LCL illustrates the isolated domain.'
  );
  await expect(
    page.locator('button[aria-label="View 2LCL In 3D"][aria-pressed="true"]')
  ).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Load Annotations', exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Structure Annotations' })
  ).toContainText('No supported UniProt reference is linked to this chain');
  expect(annotations).toEqual([]);
  expect(errors).toEqual([]);
  await page.screenshot({ path: '.local/reader-desktop.png', fullPage: true });
});
test('next and previous references update the passage and only one inline marker is active', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await companion(page).getByRole('button', { name: 'Next Reference' }).click();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2OUG' })
  ).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 2OUG shows the earlier conformation.'
  );
  await companion(page).getByRole('button', { name: 'Next Reference' }).click();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Figure 1: Structure 2LCL is shown in context.'
  );
  await expect(
    companion(page).getByRole('button', { name: 'Next Reference' })
  ).toBeDisabled();
  await companion(page)
    .getByRole('button', { name: 'Previous Reference' })
    .click();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2OUG' })
  ).toBeVisible();
  await expect(
    page.locator('[data-passage] button[aria-pressed="true"]')
  ).toHaveCount(1);
});
test('paper and passage links restore the selected reference after reload', async ({
  page,
}) => {
  await page.goto(
    `/tools/paper-structures?paper=PMC3430373&pdb=2OUG&passage=passage-3`
  );
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 2OUG shows the earlier conformation.'
  );
  await page.reload();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(passage(page, 'passage-3').getByRole('button')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});
test('invalid shared passages do not fetch an unrelated model', async ({
  page,
}) => {
  let requests = 0;
  page.on('request', (r) => {
    if (r.url().includes('kind=structure')) requests++;
  });
  await page.goto(
    '/tools/paper-structures?paper=PMC3430373&pdb=2LCL&passage=passage-3'
  );
  await expect(
    page.getByRole('alert').filter({ hasText: 'This passage' })
  ).toContainText('passage is no longer available');
  expect(requests).toBe(0);
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
});
test('a failed structure keeps the article readable and cannot display the previous model under a new title', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await page.route('**/api/paper-structures?kind=structure&id=2OUG', (route) =>
    route.fulfill({ status: 503, json: { error: 'Archive unavailable' } })
  );
  await passage(page, 'passage-3').getByRole('button').click();
  await expect(companion(page).getByRole('alert')).toContainText(
    'Archive unavailable'
  );
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
  await page.unroute('**/api/paper-structures?kind=structure&id=2OUG');
  await companion(page)
    .getByRole('button', { name: 'Retry Structure' })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
});
test('late coordinate responses cannot replace the current structure', async ({
  page,
}) => {
  await page.route(
    '**/api/paper-structures?kind=structure&id=2LCL',
    async (route) => {
      await new Promise((r) => setTimeout(r, 300));
      await route
        .fulfill({ json: { id: '2LCL', text: cif('2LCL') } })
        .catch(() => {});
    }
  );
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await passage(page, 'passage-3').getByRole('button').click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2OUG' })
  ).toBeVisible();
  await page.waitForTimeout(350);
  await expect(
    companion(page).getByRole('img', { name: 'Interactive Structure 2OUG' })
  ).toBeVisible();
});
test('metadata only papers show an explicit abstract view without inventing a full article', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?kind=paper&*', (route) => {
    const r = result();
    r.reading!.status = 'abstract';
    r.reading!.blocks = [
      {
        id: 'abstract',
        kind: 'paragraph',
        section: 'Abstract',
        text: 'Available abstract.',
        sourceUrl: r.reading!.sourceUrl,
        mentions: [],
      },
    ];
    return route.fulfill({ json: r });
  });
  await page.goto('/tools/paper-structures');
  await read(page, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/');
  await expect(page.getByText('Full Text Is Not Available Here')).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toContainText('Available abstract.');
  await expect(
    page.getByRole('heading', { name: 'Results', exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Open Original Publication' })
  ).toHaveAttribute('href', /pmc\.ncbi/);
});
test('a paper with no matched structures remains a readable paper', async ({
  page,
}) => {
  await page.route('**/api/paper-structures?kind=paper&*', (route) => {
    const r = result();
    r.structures = [];
    r.reading!.blocks.forEach((b) => (b.mentions = []));
    return route.fulfill({ json: r });
  });
  await page.goto('/tools/paper-structures');
  await read(page);
  await expect(passage(page)).toContainText('Structure 2LCL illustrates');
  await expect(page.locator('[data-passage] button')).toHaveCount(0);
});
test('invalid or interrupted new searches preserve the current reading view', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await page.getByText('Open Another Publication', { exact: true }).click();
  await page
    .getByLabel('Paper Link Or Identifier')
    .fill('https://evil.example/paper');
  await page
    .getByRole('button', { name: 'Read Publication', exact: true })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'This link' })
  ).toContainText('supported paper identifier');
  await expect(
    page.getByRole('heading', { name: 'RfaH Reading Fixture' })
  ).toBeVisible();
});
test('mobile structure panel opens alongside reading, closes cleanly, and never overflows horizontally', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  expect(
    await companion(page).evaluate((el) => getComputedStyle(el).position)
  ).toBe('fixed');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  ).toBe(true);
  await page.screenshot({ path: '.local/reader-mobile.png' });
  await companion(page)
    .getByRole('button', { name: 'Close Structure View' })
    .click();
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  await expect(
    page.locator('[data-passage] button[aria-pressed="true"]')
  ).toHaveCount(0);
});
test('WebGL failure leaves publication text and original source links available', async ({
  page,
}) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await expect(page.locator('[data-paper-viewer="error"]')).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
  await companion(page)
    .getByText('About This Structure', { exact: true })
    .click();
  await expect(
    companion(page).getByRole('link', { name: 'Coordinate Source: RCSB PDB' })
  ).toBeVisible();
});
test('reader provides section navigation, larger text, license attribution and publisher links', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await page.getByLabel('Reading Size').selectOption('Large');
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toHaveAttribute('data-size', 'Large');
  await page.getByLabel('Jump To Section').selectOption('passage-1');
  await page.getByText('Publication License', { exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'License Terms' })
  ).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/');
  await expect(
    page.getByRole('link', { name: 'View Figure In Original Publication' })
  ).toHaveAttribute('href', /#fig1$/);
});

test('keyboard references and independent structure display controls work without annotator state', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools/paper-structures');
  await read(page);
  const button = passage(page).getByRole('button', { name: 'View 2LCL In 3D' });
  await button.focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('complementary', {
    name: 'Structure Reading Companion',
  });
  await expect(panel.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-paper-viewer',
    'ready'
  );
  await panel
    .getByRole('combobox', { name: 'Structure Display' })
    .selectOption('Atoms');
  await expect(
    panel.getByRole('combobox', { name: 'Structure Display' })
  ).toHaveValue('Atoms');
  await panel.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(
    panel.getByRole('button', { name: 'Pause Rotation' })
  ).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Reset View' }).click();
  await expect(
    panel.getByRole('button', { name: 'Rotate', exact: true })
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 2LCL illustrates the isolated domain.'
  );
  await expect(panel.getByLabel('Selected Paper Passage').locator('mark')).toHaveText('2LCL');
});

// Real lysozyme coordinates and archived reference features exercise residue numbering.
const lysozymePdb = fs.readFileSync(
  'public/tools/protein-annotations/1LYZ.pdb',
  'utf8'
);
const lysozymeReference = () =>
  JSON.parse(
    fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
  );
function annotatedPaper() {
  const data = result();
  data.structures[0] = {
    ...card('1LYZ'),
    proteins: [
      {
        name: 'Lysozyme C',
        chains: ['A'],
        accessions: ['P00698'],
        organism: 'Gallus gallus',
      },
    ],
  };
  for (const block of data.reading!.blocks) {
    block.text = block.text.replaceAll('2LCL', '1LYZ');
    for (const mention of block.mentions)
      if (mention.id === '2LCL') mention.id = '1LYZ';
  }
  return data;
}
async function annotationsSetup(
  page: Page,
  data = annotatedPaper(),
  coordinates = cif('1LYZ', lysozymePdb)
) {
  await page.route('**/api/paper-structures?*', (route) => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get('kind') === 'paper') return route.fulfill({ json: data });
    const id = p.get('id')!;
    return route.fulfill({
      json: { id, text: id === '1LYZ' ? coordinates : cif(id) },
    });
  });
  await page.route('**/api/protein-annotations?*', (route) =>
    route.fulfill({ json: lysozymeReference() })
  );
}
async function openAnnotated(page: Page) {
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button').click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
}
const featuresPanel = (page: Page) =>
  page.getByRole('region', { name: 'Structure Annotations' });
const activeSite = (page: Page) =>
  featuresPanel(page)
    .getByRole('button', { name: /UniProt · Active site/ })
    .first();

async function watchViewer(page: Page) {
  // Instrument the real viewer after its bundle initializes; do not mock WebGL.
  await page.route('**/vendor/3dmol/3Dmol-3.0.0.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('public/vendor/3dmol/3Dmol-3.0.0.min.js', 'utf8') +
        `
;(() => {
  const library = window.$3Dmol;
  window.paperStyles = [];
  window.$3Dmol = { ...library, createViewer(...args) {
    const scene = library.createViewer(...args);
    window.paperScene = scene;
    const setStyle = scene.setStyle;
    scene.setStyle = function(selection, style) {
      window.paperStyles.push({ selection, style });
      return setStyle.call(this, selection, style);
    };
    return scene;
  }};
})();`,
    })
  );
}

test('annotations load automatically and highlight correctly numbered residues without moving the camera', async ({
  page,
}) => {
  await annotationsSetup(page);
  await watchViewer(page);
  await openAnnotated(page);
  await page.getByRole('tab', { name: 'Annotations', exact: true }).click();
  await expect(activeSite(page)).toBeVisible();
  const camera = await page.evaluate(() =>
    (window as any).paperScene.getView()
  );
  await activeSite(page).click();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '1'
  );
  expect(
    await page.evaluate(() => (window as any).paperStyles.at(-1))
  ).toMatchObject({
    selection: { chain: 'A', resi: [35] },
    style: { stick: { color: '#ffd166' } },
  });
  expect(
    await page.evaluate(() => (window as any).paperScene.getView())
  ).toEqual(camera);
  await passage(page, 'passage-4').getByRole('button').click();
  await expect(companion(page).getByLabel('Selected Paper Passage')).toContainText('Figure 1');
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '1'
  );
  await expect(
    featuresPanel(page).locator('button[aria-pressed="true"]')
  ).toHaveCount(1);
  await passage(page).getByRole('button').click();
  await expect(
    featuresPanel(page).locator('button[aria-pressed="true"]')
  ).toHaveCount(1);
  await featuresPanel(page)
    .getByLabel('Feature Type')
    .selectOption('Disulfide bond');
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await featuresPanel(page)
    .getByRole('button', { name: /UniProt · Disulfide bond/ })
    .first()
    .click();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '2'
  );
  await expect(
    featuresPanel(page).locator('button[aria-pressed="true"]')
  ).toHaveCount(1);
  await featuresPanel(page)
    .getByRole('button', { name: 'Clear Feature Highlight' })
    .click();
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await expect(companion(page).getByLabel('Selected Paper Passage')).toHaveText(
    'Structure 1LYZ illustrates the isolated domain.'
  );
  await page.screenshot({
    path: '.local/reader-annotations-desktop.png',
    fullPage: true,
  });
});

test('annotation request failures are retryable and wrong or ambiguous references cannot highlight the structure', async ({
  page,
}) => {
  await annotationsSetup(page);
  let mode = 'failure';
  await page.route('**/api/protein-annotations?*', (route) => {
    const data = lysozymeReference();
    if (mode === 'failure')
      return route.fulfill({
        status: 503,
        json: { error: 'Provider temporarily unavailable.' },
      });
    if (mode === 'wrong') data.accession = 'P0AFW0';
    if (mode === 'ambiguous') data.sequence += data.sequence;
    return route.fulfill({ json: data });
  });
  await openAnnotated(page);
  await expect(featuresPanel(page).getByRole('alert')).toContainText(
    'Provider temporarily unavailable'
  );
  mode = 'wrong';
  await featuresPanel(page)
    .getByRole('button', { name: 'Retry Annotations' })
    .click();
  await expect(featuresPanel(page).getByRole('alert')).toContainText(
    'did not match'
  );
  mode = 'ambiguous';
  await featuresPanel(page)
    .getByRole('button', { name: 'Retry Annotations' })
    .click();
  await expect(featuresPanel(page)).toContainText(
    'more than one equally scoring placement'
  );
  await expect(
    featuresPanel(page).getByRole('button', { name: /Highlight In 3D/ })
  ).toHaveCount(0);
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await expect(page.getByRole('article')).toBeVisible();
});

test('chain and reference changes clear selection and use the parser display chain, including unmapped chains', async ({
  page,
}) => {
  const data = annotatedPaper();
  data.structures[0].proteins = [
    { name: 'Lysozyme', chains: ['Z1'], accessions: ['P00698'], organism: '' },
    {
      name: 'Multi Reference Fixture',
      chains: ['Y2'],
      accessions: ['P00698', 'P0AFW0'],
      organism: '',
    },
  ];
  const raw = cif('1LYZ', lysozymePdb);
  const atoms = raw.split('\n').filter((l) => l.startsWith('ATOM '));
  const copied = ['Z1', 'Y2', 'X3'].flatMap((chain) =>
    atoms.map((line) => {
      const fields = line.split(' ');
      fields[5] = chain;
      return fields.join(' ');
    })
  );
  const coordinates =
    raw.slice(0, raw.indexOf('ATOM ')) + copied.join('\n') + '\n#';
  await annotationsSetup(page, data, coordinates);
  await watchViewer(page);
  await page.route('**/api/protein-annotations?*', (route) => {
    const ref = lysozymeReference();
    ref.accession = new URL(route.request().url()).searchParams.get('id');
    ref.name = `Reference ${ref.accession}`;
    return route.fulfill({ json: ref });
  });
  await openAnnotated(page);
  await activeSite(page).click();
  expect(
    await page.evaluate(
      () => (window as any).paperStyles.at(-1).selection.chain
    )
  ).toBe('A');
  await featuresPanel(page).getByLabel('Annotation Chain').selectOption('Y2');
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await activeSite(page).click();
  expect(
    await page.evaluate(
      () => (window as any).paperStyles.at(-1).selection.chain
    )
  ).toBe('B');
  await featuresPanel(page)
    .getByLabel('Reference Protein')
    .selectOption('P0AFW0');
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
  await expect(
    featuresPanel(page).getByRole('link', { name: /Reference P0AFW0/ })
  ).toBeVisible();
  await featuresPanel(page).getByLabel('Annotation Chain').selectOption('X3');
  await expect(featuresPanel(page)).toContainText(
    'No supported UniProt reference'
  );
  await expect(
    featuresPanel(page).getByRole('button', { name: /Highlight In 3D/ })
  ).toHaveCount(0);
});

test('a late annotation response cannot appear after selecting a different structure or closing the companion', async ({
  page,
}) => {
  await annotationsSetup(page);
  let release: () => void;
  let requested = false;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/protein-annotations?*', async (route) => {
    requested = true;
    await pending;
    await route.fulfill({ json: lysozymeReference() }).catch(() => {});
  });
  await openAnnotated(page);
  await expect.poll(() => requested).toBe(true);
  await expect(featuresPanel(page).getByRole('status')).toContainText(
    'Loading Annotations'
  );
  await companion(page).getByRole('button', { name: 'Next Reference' }).click();
  release!();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2OUG' })
  ).toBeVisible();
  await expect(featuresPanel(page)).toContainText(
    'No supported UniProt reference'
  );
  await expect(
    featuresPanel(page).getByRole('link', { name: /Lysozyme/ })
  ).toHaveCount(0);
  await companion(page)
    .getByRole('button', { name: 'Close Structure View' })
    .click();
  await expect(featuresPanel(page)).toHaveCount(0);
});

test('partial annotation sources keep available features and can be retried; empty features are explicit', async ({
  page,
}) => {
  await annotationsSetup(page);
  let partial = true;
  await page.route('**/api/protein-annotations?*', (route) => {
    const data = lysozymeReference();
    if (partial)
      data.sources = [
        { name: 'UniProt', status: 'available' },
        {
          name: 'InterPro',
          status: 'unavailable',
          message: 'InterPro is temporarily unavailable.',
        },
      ];
    else data.annotations = [];
    return route.fulfill({ json: data });
  });
  await openAnnotated(page);
  await expect(featuresPanel(page)).toContainText(
    'InterPro is temporarily unavailable'
  );
  await activeSite(page).click();
  partial = false;
  await featuresPanel(page)
    .getByRole('button', { name: 'Retry Annotation Sources' })
    .click();
  await expect(featuresPanel(page)).toContainText(
    'No reference features overlap'
  );
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '0'
  );
});

test('mobile annotations support keyboard highlighting and remain inside the dismissible reading companion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await annotationsSetup(page);
  await openAnnotated(page);
  await activeSite(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-paper-viewer]')).toHaveAttribute(
    'data-highlighted-residues',
    '1'
  );
  const model = await page.locator('[data-paper-viewer]').boundingBox();
  const panel = await companion(page).boundingBox();
  expect(model!.y).toBeGreaterThan(panel!.y);
  expect(model!.y).toBeLessThan(844);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: '.local/reader-annotations-mobile.png',
    fullPage: true,
  });
  await companion(page)
    .getByRole('button', { name: 'Close Structure View' })
    .click();
  await expect(featuresPanel(page)).toHaveCount(0);
  await expect(page.getByRole('article')).toBeVisible();
});

function longReadingResult() {
  const data = result();
  const block = data.reading!.blocks[1];
  const prefix =
    'The protein and its experimental context are discussed here. '.repeat(90);
  const middle =
    'Later passages describe another observation of this protein. '.repeat(70);
  block.text =
    `${prefix}Structure 2LCL is described here. ${middle}Structure 2LCL is mentioned again. ` +
    prefix;
  const first = block.text.indexOf('2LCL'),
    second = block.text.indexOf('2LCL', first + 4);
  block.mentions = [first, second].map((start) => ({
    id: '2LCL',
    start,
    end: start + 4,
    evidence: 'archive_link' as const,
  }));
  return data;
}
async function useLongPaper(page: Page, data = longReadingResult()) {
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({ json: data })
  );
}
const activeMention = (page: Page) =>
  page.locator('[data-passage] button[aria-pressed="true"]');
async function expectMentionReadable(page: Page, mobile = false) {
  await expect
    .poll(async () => {
      const rect = await activeMention(page).boundingBox();
      const side = await companion(page).boundingBox();
      if (!rect || !side) return false;
      const bottom = mobile ? side.y : page.viewportSize()!.height - 12;
      return rect.y >= (mobile ? 12 : 100) && rect.y + rect.height < bottom;
    })
    .toBe(true);
}

test('structure index and Find In Paper scroll to the exact active mention inside a long paragraph', async ({
  page,
}) => {
  await useLongPaper(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools/paper-structures');
  await read(page);
  await companion(page)
    .getByRole('button', { name: '2LCL', exact: true })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expectMentionReadable(page);
  await page.evaluate(() => window.scrollBy({ top: 650, behavior: 'instant' }));
  await companion(page).getByRole('button', { name: 'Find In Paper' }).click();
  await expectMentionReadable(page);
  await expect(activeMention(page)).toBeFocused();
  const second = passage(page)
    .getByRole('button', { name: 'View 2LCL In 3D' })
    .nth(1);
  await second.click();
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expectMentionReadable(page);
  await page.evaluate(() =>
    window.scrollBy({ top: -550, behavior: 'instant' })
  );
  await companion(page)
    .getByRole('button', { name: 'Return To Passage' })
    .click();
  await expectMentionReadable(page);
  await expect(second).toBeFocused();
});

test('mobile structure selection and Find In Paper keep the exact text above the companion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await useLongPaper(page);
  await page.goto('/tools/paper-structures');
  await read(page);
  await companion(page)
    .getByRole('button', { name: '2LCL', exact: true })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expectMentionReadable(page, true);
  await page.evaluate(() => window.scrollBy({ top: 600, behavior: 'instant' }));
  await companion(page).getByRole('button', { name: 'Find In Paper' }).click();
  await expectMentionReadable(page, true);
  await expect(activeMention(page)).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({ path: '.local/paper-mention-mobile.png' });
});

test('a shared structure without a passage opens and scrolls to its first available mention', async ({
  page,
}) => {
  await useLongPaper(page);
  await page.goto('/tools/paper-structures?paper=PMC3430373&pdb=2LCL');
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expectMentionReadable(page);
  await expect(
    passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).first()
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    companion(page).getByRole('button', { name: 'Find In Paper' })
  ).toBeVisible();
});

test('records with no mention in available text do not offer a misleading text jump', async ({
  page,
}) => {
  const data = result();
  for (const block of data.reading!.blocks) block.mentions = [];
  await useLongPaper(page, data);
  await page.goto('/tools/paper-structures');
  await read(page);
  await companion(page)
    .getByRole('button', { name: '2LCL', exact: true })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(companion(page)).toContainText(
    'No matching mention was found in the available text.'
  );
  await expect(
    companion(page).getByRole('button', { name: 'Find In Paper' })
  ).toHaveCount(0);
  await expect(activeMention(page)).toHaveCount(0);
});

const FIGURE_URL =
  'https://cdn.ncbi.nlm.nih.gov/pmc/blobs/abcd/3430373/abc123/figure1.jpg';
async function withFigure(page: Page, available = true) {
  const data = result();
  data.reading!.blocks[3].figure = {
    label: 'Figure 1',
    images: [
      {
        file: 'figure1.jpg',
        alt: 'Two alternative protein folds',
        url: available ? FIGURE_URL : null,
        width: 700,
        height: 633,
      },
    ],
  };
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({ json: data })
  );
  await page.route(FIGURE_URL, (route) =>
    route.fulfill({
      contentType: 'image/webp',
      body: fs.readFileSync('public/images/projects/rfah-2oug.webp'),
    })
  );
}
test('paper figures load alongside interactive captions, enlarge, zoom and return keyboard focus', async ({
  page,
}) => {
  await withFigure(page);
  await page.goto('/tools/paper-structures');
  await read(page);
  const figure = passage(page, 'passage-4');
  const enlarge = figure.getByRole('button', {
    name: 'Enlarge Figure 1',
    exact: true,
  });
  await enlarge.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      figure
        .locator('img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
    )
    .toBeGreaterThan(0);
  await enlarge.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Figure 1', exact: true });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText('Figure 1: Structure 2LCL is shown in context.')
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Zoom In', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'Fit Figure', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() =>
      dialog
        .locator('[data-zoom]')
        .evaluate((e) => e.scrollWidth > e.clientWidth)
    )
    .toBe(true);
  await dialog.getByRole('button', { name: 'Fit Figure', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(enlarge).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => document.body.style.overflow))
    .not.toBe('hidden');
  await figure.getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
});
test('failed figure downloads keep the caption and original figure link usable', async ({
  page,
}) => {
  await withFigure(page);
  await page.route(FIGURE_URL, (route) =>
    route.fulfill({ status: 404, body: 'Unavailable' })
  );
  await page.goto('/tools/paper-structures');
  await read(page);
  const figure = passage(page, 'passage-4');
  await figure.scrollIntoViewIfNeeded();
  await expect(
    figure.getByText('This image is unavailable here.', { exact: false })
  ).toBeVisible();
  await expect(
    figure.getByRole('button', { name: 'Enlarge Figure 1', exact: true })
  ).toHaveCount(0);
  await expect(
    figure.getByRole('link', { name: 'View Figure In Original Publication' })
  ).toHaveAttribute('href', /PMC3430373\/#fig1$/);
  await expect(
    figure.getByRole('button', { name: 'View 2LCL In 3D' })
  ).toBeVisible();
});
test('unresolved figures retain their source and do not render broken images', async ({
  page,
}) => {
  await withFigure(page, false);
  await page.goto('/tools/paper-structures');
  await read(page);
  const figure = passage(page, 'passage-4');
  await figure.scrollIntoViewIfNeeded();
  await expect(figure.locator('img')).toHaveCount(0);
  await expect(
    figure.getByText('This image is unavailable here.', { exact: false })
  ).toBeVisible();
  await expect(figure.locator('figcaption')).toContainText(
    'Figure 1: Structure 2LCL'
  );
});
test('enlarged figures fit mobile screens above the open structure companion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await withFigure(page);
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await passage(page, 'passage-4')
    .getByRole('button', { name: 'Enlarge Figure 1', exact: true })
    .evaluate((button: HTMLButtonElement) => button.click());
  const dialog = page.getByRole('dialog', { name: 'Figure 1', exact: true });
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  expect(bounds!.height).toBeLessThanOrEqual(844);
  const close = dialog.getByRole('button', { name: 'Close Enlarged Figure' });
  await expect(close).toBeVisible();
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(companion(page)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(391);
});

test('large NMR ensemble references open the first model without a token limit error', async ({
  page,
}) => {
  const data = result();
  data.structures[0] = card('2JP1');
  const block = data.reading!.blocks[1];
  block.text = block.text.replace('2LCL', '2JP1');
  block.mentions[0].id = '2JP1';
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({ json: data })
  );
  await page.route('**/api/paper-structures?kind=structure&id=2JP1', (route) =>
    route.fulfill({
      json: { id: '2JP1', name: '2JP1.cif', text: cifEnsemble() },
    })
  );
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page).getByRole('button', { name: 'View 2JP1 In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2JP1', exact: true })
  ).toBeVisible();
  await expect(companion(page)).toContainText('First Deposited Model');
  await expect(companion(page)).not.toContainText('too complex');
  await page
    .getByLabel('Structure Display', { exact: true })
    .selectOption('Atoms');
  await expect(
    page.locator('[data-paper-viewer="ready"] canvas')
  ).toBeVisible();
});

async function visibleMoleculePixels(page: Page) {
  const screenshot = await page
    .locator('[data-paper-viewer] [role="img"]')
    .screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let visible = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 50 && pixels[i + 1] > 100 && pixels[i + 2] > 120)
        visible++;
    return visible;
  }, screenshot.toString('base64'));
}

test('returning to cached structures always applies ribbons before reporting ready', async ({
  page,
}) => {
  await watchViewer(page);
  await page.goto('/tools/paper-structures');
  await read(page);
  for (const id of ['2LCL', '2OUG', '2LCL', '2OUG', '2LCL']) {
    await page
      .getByRole('button', { name: `View ${id} In 3D`, exact: true })
      .first()
      .click();
    await expect(
      companion(page).getByRole('heading', { name: `PDB ${id}`, exact: true })
    ).toBeVisible();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const atoms = (window as any).paperScene.getModel().selectedAtoms({});
          return (
            atoms.length > 0 && atoms.every((atom: any) => !!atom.style.cartoon)
          );
        })
      )
      .toBe(true);
    expect(await visibleMoleculePixels(page)).toBeGreaterThan(100);
  }
  const view = await page.evaluate(() => (window as any).paperScene.getView());
  await passage(page, 'passage-4')
    .getByRole('button', { name: 'View 2LCL In 3D' })
    .click();
  expect(
    await page.evaluate(() => (window as any).paperScene.getView())
  ).toEqual(view);
});

test('atom display survives cached switches and a viewer retry without leaving an empty canvas', async ({
  page,
}) => {
  await watchViewer(page);
  await page.goto('/tools/paper-structures');
  await read(page);
  for (const id of ['2LCL', '2OUG']) {
    await page
      .getByRole('button', { name: `View ${id} In 3D`, exact: true })
      .first()
      .click();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  }
  await page
    .getByLabel('Structure Display', { exact: true })
    .selectOption('Atoms');
  for (const id of ['2LCL', '2OUG']) {
    await page
      .getByRole('button', { name: `View ${id} In 3D`, exact: true })
      .first()
      .click();
    await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
    await expect(
      page.getByLabel('Structure Display', { exact: true })
    ).toHaveValue('Atoms');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const atoms = (window as any).paperScene.getModel().selectedAtoms({});
          return (
            atoms.length > 0 && atoms.every((atom: any) => !!atom.style.stick)
          );
        })
      )
      .toBe(true);
    expect(await visibleMoleculePixels(page)).toBeGreaterThan(100);
  }
  await page
    .locator('[data-paper-viewer] canvas')
    .dispatchEvent('webglcontextlost', { bubbles: true, cancelable: true });
  await expect(page.locator('[data-paper-viewer="error"]')).toBeVisible();
  await page
    .getByRole('button', { name: 'Retry 3D View', exact: true })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(page.locator('[data-paper-viewer] canvas')).toHaveCount(1);
  expect(await visibleMoleculePixels(page)).toBeGreaterThan(100);
});

// Protein names open a chooser; they never silently assign a species or variant.
async function namedPaper(page: Page) {
  const data = result();
  data.reading!.blocks.push({
    id: 'protein-names',
    kind: 'paragraph',
    section: 'Discussion',
    text: 'T. elongatus KaiB and XCL1 were compared with RfaH. A KaiB V83S variant has a different context.',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/#discussion',
    mentions: [],
  });
  await page.route('**/api/paper-structures?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') === 'paper') return route.fulfill({ json: data });
    const id = params.get('id')!;
    return route.fulfill({
      json: { id, name: `${id}.cif`, text: cif('2OUG') },
    });
  });
  await page.route('**/api/paper-proteins?*', (route) =>
    route.fulfill({
      json: nameResults(
        new URL(route.request().url()).searchParams.get('q') || 'KaiB'
      ),
    })
  );
  await page.goto('/tools/paper-structures');
  await read(page);
}
function nameResults(query = 'KaiB', start = 0, total = 2) {
  return {
    query,
    organism: '',
    start,
    total,
    partial: false,
    matches: [
      {
        entityId: '5JYT_1',
        name: 'Circadian clock protein KaiB',
        organism: 'Thermosynechococcus vestitus BP-1',
        chains: ['A'],
        accessions: [],
        mutation: 'G89A, D91R',
        structure: { ...card('5JYT'), title: 'KaiB variant', relations: [] },
      },
      {
        entityId: '1R5P_1',
        name: 'Circadian oscillation regulator',
        organism: 'Nostoc sp.',
        chains: ['A'],
        accessions: [],
        mutation: null,
        structure: {
          ...card('1R5P'),
          title: 'KaiB archive model',
          relations: [],
        },
      },
    ],
  };
}
const proteinDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Find Related Structures' });

test('KaiB name opens a species and mutation chooser before loading a related model', async ({
  page,
}) => {
  await namedPaper(page);
  const names = passage(page, 'protein-names');
  await names
    .getByRole('button', { name: 'Find Structures For KaiB' })
    .first()
    .click();
  const dialog = proteinDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('G89A, D91R', { exact: false })).toBeVisible();
  await expect(
    dialog.getByText('Not specified in the archive record.', { exact: false })
  ).toBeVisible();
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'View 5JYT In 3D' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 5JYT' })
  ).toBeVisible();
  await expect(
    companion(page).getByText(
      'This is a related archive result, not a verified reference in this paper.',
      { exact: false }
    )
  ).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage').locator('mark')).toHaveText('KaiB');
  await expect(page).not.toHaveURL(/pdb=5JYT/);
  await companion(page).getByRole('button', { name: 'Find In Paper' }).click();
  await expect(
    names.getByRole('button', { name: 'Find Structures For KaiB' }).first()
  ).toBeFocused();
  await passage(page).getByRole('button', { name: 'View 2LCL In 3D' }).click();
  await expect(
    companion(page).getByText('Found By Name:', { exact: false })
  ).toHaveCount(0);
  await expect(
    companion(page).getByRole('heading', { name: 'PDB 2LCL' })
  ).toBeVisible();
});
test('protein search can be dismissed with Escape and returns keyboard focus', async ({
  page,
}) => {
  await namedPaper(page);
  const button = passage(page, 'protein-names').getByRole('button', {
    name: 'Find Structures For RfaH',
  });
  await button.click();
  await expect(proteinDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(proteinDialog(page)).toHaveCount(0);
  await expect(button).toBeFocused();
});
test('manual lookup supports accessions, an organism filter, and no-result feedback', async ({
  page,
}) => {
  await namedPaper(page);
  let received = '';
  await page.route('**/api/paper-proteins?*', (route) => {
    received = route.request().url();
    return route.fulfill({
      json: {
        ...nameResults('Q79PF5'),
        organism: 'Synechococcus',
        total: 0,
        matches: [],
      },
    });
  });
  await page
    .getByRole('button', { name: 'Find A Protein', exact: true })
    .click();
  const dialog = proteinDialog(page);
  await dialog.getByLabel('Protein Name Or Accession').fill('Q79PF5');
  await dialog
    .getByLabel('Organism (Optional)', { exact: true })
    .fill('Synechococcus');
  await dialog
    .getByRole('button', { name: 'Search Structures', exact: true })
    .click();
  await expect(
    dialog.getByText('No Matching Experimental Structures', { exact: false })
  ).toBeVisible();
  expect(new URL(received).searchParams.get('organism')).toBe('Synechococcus');
  expect(new URL(received).searchParams.get('q')).toBe('Q79PF5');
});
test('protein search failures are retryable and stale requests cannot replace the latest results', async ({
  page,
}) => {
  await namedPaper(page);
  let attempts = 0;
  await page.route('**/api/paper-proteins?*', async (route) => {
    const q = new URL(route.request().url()).searchParams.get('q')!;
    if (++attempts === 1)
      return route.fulfill({
        status: 502,
        json: { error: 'Search temporarily unavailable.' },
      });
    if (q === 'KaiB') await new Promise((r) => setTimeout(r, 500));
    return route.fulfill({ json: nameResults(q) }).catch(() => {});
  });
  await passage(page, 'protein-names')
    .getByRole('button', { name: 'Find Structures For KaiB' })
    .first()
    .click();
  const dialog = proteinDialog(page);
  await expect(dialog.getByRole('alert')).toContainText(
    'Search temporarily unavailable'
  );
  await dialog.getByRole('button', { name: 'Retry Search' }).click();
  await dialog.getByLabel('Protein Name Or Accession').fill('XCL1');
  await dialog
    .getByRole('button', { name: 'Search Structures', exact: true })
    .click();
  await expect(dialog.getByRole('status')).toContainText('XCL1');
  await page.waitForTimeout(600);
  await expect(dialog.getByRole('status')).toContainText('XCL1');
});
test('protein search pages retain the submitted query and preserve partial-record feedback', async ({
  page,
}) => {
  await namedPaper(page);
  await page.route('**/api/paper-proteins?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const start = Number(params.get('start'));
    return route.fulfill({
      json: {
        ...nameResults(params.get('q')!, start, 22),
        partial: start === 20,
      },
    });
  });
  await passage(page, 'protein-names')
    .getByRole('button', { name: 'Find Structures For RfaH' })
    .click();
  const dialog = proteinDialog(page);
  await expect(dialog.getByText('Page 1 Of 2')).toBeVisible();
  await dialog.getByLabel('Protein Name Or Accession').fill('unsubmitted');
  await dialog.getByRole('button', { name: 'Next Results' }).click();
  await expect(dialog.getByRole('status')).toContainText('RfaH');
  await expect(dialog.getByText('Page 2 Of 2')).toBeVisible();
  await expect(
    dialog.getByText('Some archive records could not be retrieved.', {
      exact: false,
    })
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Next Results' })
  ).toBeDisabled();
});
test('related coordinates can retry without losing the originating protein name or passage', async ({
  page,
}) => {
  await namedPaper(page);
  let attempts = 0;
  await page.route('**/api/paper-structures?kind=structure&id=5JYT', (route) =>
    ++attempts === 1
      ? route.fulfill({
          status: 502,
          json: { error: 'Coordinates temporarily unavailable.' },
        })
      : route.fulfill({ json: { id: '5JYT', text: cif('2OUG') } })
  );
  await passage(page, 'protein-names')
    .getByRole('button', { name: 'Find Structures For KaiB' })
    .nth(1)
    .click();
  await proteinDialog(page)
    .getByRole('button', { name: 'View 5JYT In 3D' })
    .click();
  await expect(companion(page).getByRole('alert')).toContainText(
    'Coordinates temporarily unavailable'
  );
  await companion(page)
    .getByRole('button', { name: 'Retry Structure' })
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(companion(page).getByLabel('Selected Paper Passage').locator('mark')).toHaveText('KaiB');
  await companion(page).getByRole('button', { name: 'Find In Paper' }).click();
  await expect(
    passage(page, 'protein-names')
      .getByRole('button', { name: 'Find Structures For KaiB' })
      .nth(1)
  ).toBeFocused();
});
test('protein search and chosen structure fit mobile screens with the exact name still reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await namedPaper(page);
  await passage(page, 'protein-names')
    .getByRole('button', { name: 'Find Structures For KaiB' })
    .first()
    .click();
  const dialog = proteinDialog(page);
  await expect(
    dialog.getByRole('button', { name: 'View 5JYT In 3D' })
  ).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(box!.height).toBeLessThanOrEqual(844);
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  ).toBe(true);
  await dialog.getByRole('button', { name: 'View 5JYT In 3D' }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await companion(page).getByRole('button', { name: 'Find In Paper' }).click();
  const reference = passage(page, 'protein-names')
    .getByRole('button', { name: 'Find Structures For KaiB' })
    .first();
  await expect(reference).toBeFocused();
  expect((await reference.boundingBox())!.y).toBeLessThan(
    (await companion(page).boundingBox())!.y
  );
});

test('hover previews show the source passage and open one combined investigation panel', async ({ page }) => {
  const structureRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/paper-structures?kind=structure')) structureRequests.push(request.url());
  });
  await page.goto('/tools/paper-structures');
  await read(page);
  const first = passage(page, 'passage-3').getByRole('button', { name: 'View 2OUG In 3D' });
  await first.hover();
  const preview = page.getByRole('dialog', { name: 'Inspect 2OUG', exact: true });
  await expect(preview).toContainText('Structure 2OUG shows the earlier conformation.');
  expect(structureRequests).toEqual([]);
  await preview.getByRole('button', { name: 'Inspect This' }).hover();
  await expect(preview).toBeVisible();
  await preview.getByRole('button', { name: 'Inspect This' }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Investigate', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tablist', { name: 'Structure Details' }).getByRole('tab')).toHaveCount(2);
  const investigation = page.getByRole('tabpanel', { name: 'Investigate', exact: true });
  await expect(investigation).toBeFocused();
  await expect(investigation.getByRole('region', { name: 'Experimental Paper Insights' })).toBeVisible();
  await expect(investigation.getByRole('region', { name: 'Structure Investigation' })).toBeVisible();
  await expect(investigation.getByLabel('Passage Excerpt')).toHaveValue('Structure 2OUG shows the earlier conformation.');
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await page.getByRole('button', { name: 'Close Structure View' }).click();
  // The same structure can have a different description in a figure caption.
  await passage(page, 'passage-4').getByRole('button', { name: 'View 2LCL In 3D' }).hover();
  const captionPreview = page.getByRole('dialog', { name: 'Inspect 2LCL', exact: true });
  await expect(captionPreview).toContainText('Figure 1: Structure 2LCL is shown in context.');
  await captionPreview.getByRole('button', { name: 'Inspect This' }).click();
  await expect(investigation.getByLabel('Passage Excerpt')).toHaveValue('Figure 1: Structure 2LCL is shown in context.');
});

test('structure previews support keyboard dismissal and stay within small screens', async ({ page }) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  const reference = passage(page).getByRole('button', { name: 'View 2LCL In 3D' });
  const preview = page.getByRole('dialog', { name: 'Inspect 2LCL', exact: true });
  await reference.focus();
  await expect(preview).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(preview.getByRole('button', { name: 'Inspect This' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(reference).toBeFocused();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.getByLabel('Reading Size').focus();
    await page.mouse.move(0, 0);
    await reference.hover();
    await expect(preview).toBeVisible();
    const box = (await preview.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(800);
    await preview.screenshot({ path: `.local/structure-reference-preview-${width}.png` });
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(preview).toHaveCount(0);
});

test('a bare reference provides inspection without inventing a description or requiring hover', async ({ page }) => {
  await page.route('**/api/paper-structures?*', route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('kind') !== 'paper') return route.fallback();
    const paper = result();
    paper.reading!.blocks[1] = { ...paper.reading!.blocks[1], text: '2LCL', mentions: [{ id: '2LCL', start: 0, end: 4, evidence: 'verified_id' }] };
    return route.fulfill({ json: paper });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/paper-structures');
  await read(page);
  const reference = passage(page).getByRole('button', { name: 'View 2LCL In 3D' });
  await reference.dispatchEvent('pointerenter', { pointerType: 'touch' });
  await expect(page.getByRole('dialog', { name: 'Inspect 2LCL', exact: true })).toHaveCount(0);
  await reference.focus();
  const preview = page.getByRole('dialog', { name: 'Inspect 2LCL', exact: true });
  await expect(preview).toContainText('No descriptive passage accompanies this reference.');
  await expect(preview.locator('blockquote')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await reference.click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Structure Investigation' })).toBeVisible();
});

test('structure investigation compares real coordinates, highlights neighbors, and exports reproducible evidence', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page, 'passage-3')
    .getByRole('button', { name: 'View 2OUG In 3D' })
    .click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  const investigation = page.getByRole('region', {
    name: 'Structure Investigation',
  });
  await expect(investigation.getByRole('combobox', { name: 'Protein 2 Structure', exact: true })).toHaveValue('');
  await investigation.getByRole('combobox', { name: 'Protein 2 Structure', exact: true }).selectOption('2LCL');
  await investigation
    .getByRole('button', { name: 'Load Comparison', exact: true })
    .click();
  await expect(
    investigation.getByRole('button', { name: 'Download Investigation' })
  ).toBeVisible({ timeout: 20000 });
  await expect(
    companion(page).locator('[data-comparison-viewer="ready"]')
  ).toBeVisible();
  const neighbor = investigation
    .getByRole('button')
    .filter({ has: page.locator('[data-status]') })
    .first();
  await neighbor.click();
  await expect(neighbor).toHaveAttribute('aria-pressed', 'true');
  const downloaded = page.waitForEvent('download');
  await investigation
    .getByRole('button', { name: 'Download Investigation' })
    .click();
  const download = await downloaded;
  const saved = await download.path();
  const report = JSON.parse(fs.readFileSync(saved!, 'utf8'));
  expect(report.schema).toBe('paper-structure-investigation/1.0');
  expect(report.passage.text).toContain('2OUG');
  expect(report.structures).toHaveLength(2);
  expect(report.structures[0].sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(report.structures[0].pdb).toContain('ATOM');
  expect(report.environment.contacts.length).toBeGreaterThan(0);
  expect(report.alignment.mode).toBe('sequence');
  await investigation.getByLabel('Contact Threshold').selectOption('6');
  await expect(
    investigation.getByText('Observed neighbors within 6.0 Å.', {
      exact: false,
    })
  ).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await companion(page)
      .getByRole('img', { name: 'Aligned Protein Structures' })
      .scrollIntoViewIfNeeded();
    const box = await investigation.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(
      await investigation.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
    ).toBe(true);
    await companion(page).screenshot({
      path: `.local/structure-investigation-${width}.png`,
    });
    const contacts = investigation.getByLabel('Contact Measurements');
    await contacts.scrollIntoViewIfNeeded();
    await companion(page).screenshot({
      path: `.local/contact-measurements-${width}.png`,
    });
    const layout = await contacts.evaluate((list) => {
      const cards = Array.from(list.querySelectorAll('button'));
      return {
        scrolls: list.scrollHeight > list.clientHeight,
        fitsWidth: list.scrollWidth <= list.clientWidth + 1,
        cards: cards.map((card, index) => {
          const box = card.getBoundingClientRect();
          const next = cards[index + 1]?.getBoundingClientRect();
          return {
            separated: !next || next.top >= box.bottom + 8,
            textContained: Array.from(card.children).every((child) => {
              const text = child.getBoundingClientRect();
              return (
                text.top >= box.top && text.bottom <= box.bottom &&
                text.left >= box.left && text.right <= box.right
              );
            }),
          };
        }),
      };
    });
    expect(layout.scrolls).toBe(true);
    expect(layout.fitsWidth).toBe(true);
    expect(layout.cards.length).toBeGreaterThan(1);
    for (const card of layout.cards) {
      expect(card.separated).toBe(true);
      expect(card.textContained).toBe(true);
    }
    const last = contacts.getByRole('button').last();
    await last.scrollIntoViewIfNeeded();
    expect(await contacts.evaluate((list) => list.scrollTop)).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test('investigation rejects bad accessions, accepts a local file, and resets when the primary changes', async ({
  page,
}) => {
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page, 'passage-3')
    .getByRole('button', { name: 'View 2OUG In 3D' })
    .click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  const investigation = page.getByRole('region', {
    name: 'Structure Investigation',
  });
  await investigation.getByLabel('Comparison Source').selectOption('pdb');
  await investigation
    .getByLabel('Protein 2 Structure', { exact: true })
    .fill('bad');
  await investigation
    .getByRole('button', { name: 'Load Comparison', exact: true })
    .click();
  await expect(investigation.getByRole('alert')).toContainText('valid PDB');
  await investigation.getByLabel('Comparison Source').selectOption('file');
  await investigation
    .getByLabel('Comparison Structure File')
    .setInputFiles('public/structures/rfah/2LCL-CTD.pdb');
  await expect(
    investigation.getByRole('button', { name: 'Download Investigation' })
  ).toBeVisible({ timeout: 15000 });
  await passage(page, 'passage-2')
    .getByRole('button', { name: 'View 2LCL In 3D' })
    .click();
  await expect(
    investigation.getByRole('button', { name: 'Download Investigation' })
  ).toHaveCount(0);
  await expect(investigation.getByLabel('Comparison Source')).toHaveValue(
    'paper'
  );
});

test('AI site investigations retain exact passage evidence and reader selection is sent to insights', async ({
  page,
}) => {
  const insights = await setupInsights(page);
  await expect(
    insights.getByRole('button', { name: 'Inspect This Site' })
  ).toBeEnabled();
  await insights.getByRole('button', { name: 'Inspect This Site' }).click();
  const investigation = page.getByRole('region', {
    name: 'Structure Investigation',
  });
  await expect(
    investigation.getByText('Site Suggested By Experimental AI')
  ).toBeVisible();
  await expect(
    investigation.getByLabel('Site To Inspect').locator('option:checked')
  ).toContainText('35'); // UniProt position 53 maps to observed author residue 35.
  await investigation
    .locator('summary')
    .filter({ hasText: 'Site Suggested By Experimental AI' })
    .click();
  await expect(investigation.locator('blockquote')).toContainText('residue 53');
  await passage(page)
    .locator('p')
    .evaluate((el) => {
      const node = el.firstChild!;
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 19);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    });
  await passage(page).dispatchEvent('pointerup');
  await page
    .getByRole('button', { name: 'Analyze Highlighted Passage' })
    .click();
  await expect(insights.getByLabel('Passage Excerpt')).toHaveValue(
    'Lysozyme residue 53'
  );
});

test('a cancelled remote comparison cannot overwrite a later local structure', async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/api/paper-structures?kind=structure&id=2LCL',
    async (route) => {
      await pending;
      await route.fulfill({ json: { id: '2LCL', text: cif('2LCL') } });
    }
  );
  await page.goto('/tools/paper-structures');
  await read(page);
  await passage(page, 'passage-3')
    .getByRole('button', { name: 'View 2OUG In 3D' })
    .click();
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  const investigation = page.getByRole('region', {
    name: 'Structure Investigation',
  });
  await investigation.getByRole('combobox', { name: 'Protein 2 Structure', exact: true }).selectOption('2LCL');
  await investigation
    .getByRole('button', { name: 'Load Comparison', exact: true })
    .click();
  await expect(investigation.getByRole('status')).toContainText(
    'Loading Comparison'
  );
  await investigation.getByLabel('Comparison Source').selectOption('file');
  await investigation
    .getByLabel('Comparison Structure File')
    .setInputFiles('public/structures/rfah/2OUG-CTD.pdb');
  await expect(
    investigation.getByRole('button', { name: 'Download Investigation' })
  ).toBeVisible();
  release();
  await expect(
    investigation.locator('summary').filter({ hasText: 'Comparison:' })
  ).toContainText('2OUG-CTD.pdb');
  const downloaded = page.waitForEvent('download');
  await investigation
    .getByRole('button', { name: 'Download Investigation' })
    .click();
  const report = JSON.parse(
    fs.readFileSync((await (await downloaded).path())!, 'utf8')
  );
  expect(report.structures[1].source).toBe('Local File: 2OUG-CTD.pdb');
  expect(report.environment.counts['Only In Protein 1']).toBe(0);
  expect(report.environment.counts['Only In Protein 2']).toBe(0);
});


test('reported changes carry quoted native references into an investigation with the viewer on top', async ({ page }) => {
  const insights = await setupInsights(page, 'change-native');
  const changes = insights.getByRole('region', { name: 'Changes Reported In The Paper' });
  await expect(changes).toContainText('loses a close contact');
  await expect(changes).toContainText('Suggested Native Reference: 1LYZ');
  await expect(insights.getByText('Use up to 3,000 characters', { exact: false })).toHaveCount(0);
  await expect(insights.getByText('The model prepares while your paper loads', { exact: false })).toHaveCount(0);
  await expect(changes.getByRole('button', { name: 'Inspect This Change' })).toBeEnabled();
  await changes.getByRole('button', { name: 'Inspect This Change' }).click();
  const investigation = page.getByRole('region', { name: 'Structure Investigation' });
  await expect(investigation.getByLabel('Protein 2 Structure', { exact: true })).toHaveValue('1LYZ');
  await expect(investigation.getByLabel('Reported Change')).toContainText('loses a close contact');
  await investigation.getByRole('button', { name: 'Load Comparison', exact: true }).click();
  const viewer = companion(page).locator('[data-comparison-viewer="ready"]');
  await expect(viewer).toBeVisible({ timeout: 20000 });
  const topViewer = companion(page).locator('[data-investigation-viewer]');
  expect(await topViewer.evaluate(el => !!(el.compareDocumentPosition(document.querySelector('[role="tablist"][aria-label="Structure Details"]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(topViewer.locator('[data-comparison-viewer]')).toHaveCount(1);
  await expect(page.locator('[data-paper-viewer]')).toHaveCount(0);
  const downloaded = page.waitForEvent('download');
  await investigation.getByRole('button', { name: 'Download Investigation' }).click();
  const report = JSON.parse(fs.readFileSync((await (await downloaded).path())!, 'utf8'));
  expect(report.reportedChange.description).toContain('loses a close contact');
  expect(report.comparisonReference).toMatchObject({ id: '1LYZ', role: 'native', basis: 'Native Lysozyme (1LYZ) was the reference.' });
  await page.getByRole('tab', { name: 'Annotations', exact: true }).click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(viewer).toHaveCount(0);
  await page.getByRole('tab', { name: 'Investigate', exact: true }).click();
  await expect(viewer).toBeVisible();
  await expect.poll(() => companion(page).evaluate(el => el.scrollTop)).toBe(0);
  await companion(page).screenshot({ path: '.local/reported-change-top-viewer.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await topViewer.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await companion(page).screenshot({ path: '.local/reported-change-top-viewer-mobile.png' });
});

test('changes without residue numbers require an explicit site and changes without a reference never select an arbitrary PDB', async ({ page }) => {
  const insights = await setupInsights(page, 'change-no-site');
  const changes = insights.getByRole('region', { name: 'Changes Reported In The Paper' });
  await expect(changes.getByRole('button', { name: 'Inspect This Change' })).toBeEnabled();
  await changes.getByRole('button', { name: 'Inspect This Change' }).click();
  const investigation = page.getByRole('region', { name: 'Structure Investigation' });
  await expect(investigation.getByLabel('Site To Inspect')).toHaveValue('');
  await investigation.getByRole('button', { name: 'Load Comparison', exact: true }).click();
  await expect(investigation.getByText('1LYZ.cif', { exact: true })).toBeVisible();
  await expect(page.locator('[data-comparison-viewer]')).toHaveCount(0);
  await investigation.getByLabel('Site To Inspect').selectOption({ index: 1 });
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
});

test('unidentified references stay unassigned and completed change reports survive a reload', async ({ page }) => {
  const insights = await setupInsights(page, 'change-no-reference');
  await expect(insights.getByText('Reference Not Identified.', { exact: false })).toBeVisible();
  await expect(insights.getByRole('button', { name: 'Inspect This Change' })).toBeEnabled();
  await page.reload();
  const tab = page.getByRole('tab', { name: 'Investigate', exact: true });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(insights.getByText('Cached Insights Ready', { exact: true })).toBeVisible();
  await expect(insights.getByText('loses a close contact', { exact: true })).toBeVisible();
  await insights.getByRole('button', { name: 'Inspect This Change' }).click();
  const investigation = page.getByRole('region', { name: 'Structure Investigation' });
  await expect(investigation.getByRole('combobox', { name: 'Protein 2 Structure', exact: true })).toHaveValue('');
  await expect(investigation.getByRole('button', { name: 'Load Comparison', exact: true })).toBeDisabled();
});

for (const scenario of ['change-other-protein', 'change-bad-quote']) {
  test(`unsupported change cannot seed the selected structure: ${scenario}`, async ({ page }) => {
    const insights = await setupInsights(page, scenario);
    await expect(insights.getByRole('button', { name: 'Inspect This Change' })).toBeDisabled();
    await expect(insights.getByText('supporting quote could not be verified', { exact: false })).toBeVisible();
  });
}
