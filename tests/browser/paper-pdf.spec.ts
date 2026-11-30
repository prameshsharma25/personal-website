import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { articlePdf } from '../fixtures/article-pdf';

async function upload(
  page: Page,
  buffer = articlePdf([
    ['RfaH changes conformation. PDB ID: 2OUG.'],
    ['The second page discusses 2OUG.'],
  ])
) {
  await page.getByRole('button', { name: 'Upload PDF', exact: true }).click();
  await page
    .getByLabel('Article PDF', { exact: true })
    .setInputFiles({
      name: 'article.pdf',
      mimeType: 'application/pdf',
      buffer,
    });
  await page.getByRole('button', { name: 'Read PDF', exact: true }).click();
}
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Keep model downloads out of reading tests. PDF.js uses a real native worker.
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.Worker = function (url: string | URL, options?: WorkerOptions) {
      if (String(url).includes('/vendor/paper-ai/'))
        return {
          postMessage() {},
          terminate() {},
          addEventListener() {},
          removeEventListener() {},
        };
      return new NativeWorker(url, options);
    } as unknown as typeof Worker;
  });
  await page.goto('/tools/paper-structures');
});

for (const mobile of [false, true]) {
  test(`local PDF works with unavailable paper APIs on ${mobile ? 'mobile' : 'desktop'}`, async ({
    page,
  }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const articleRequests: string[] = [];
    await page.route('**/api/paper-structures?*', (route) => {
      articleRequests.push(route.request().url());
      return route.fulfill({
        status: 502,
        json: { error: 'Gateway unavailable' },
      });
    });
    await upload(page);
    const article = page.getByRole('article', { name: 'Publication Text' });
    await expect(article).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Protein Conformations', exact: true })
    ).toBeVisible();
    await expect(article).toContainText('The second page discusses 2OUG');
    await expect(
      article.getByRole('button', { name: 'View 2OUG In 3D', exact: true })
    ).toHaveCount(2);
    await expect(
      page.getByRole('button', { name: 'Copy Reading Link', exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Refresh Paper', exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Open Original PDF', exact: false })
    ).toHaveAttribute('href', /^blob:/);
    expect(articleRequests).toEqual([]);
    expect(new URL(page.url()).search).toBe('');
    await page
      .getByLabel('Jump To Section', { exact: true })
      .selectOption('pdf-page-2');
    await expect(page.locator('#pdf-page-2')).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    ).toBe(true);
    await article
      .getByRole('button', { name: 'View 2OUG In 3D', exact: true })
      .first()
      .click();
    await expect(page.getByRole('region', { name: 'Interactive Publication Viewer' }).getByRole('alert')).toContainText('Gateway unavailable');
    await expect(article).toContainText('The second page discusses 2OUG');
  });
}
test('a local PDF opens its referenced coordinates and keeps passage navigation', async ({
  page,
}) => {
  const pdb = fs.readFileSync('public/structures/rfah/2OUG-CTD.pdb', 'utf8');
  const fields = [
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
  ];
  const text =
    'data_2OUG\nloop_\n' +
    fields.map((f) => `_atom_site.${f}`).join('\n') +
    '\n' +
    pdb
      .split('\n')
      .filter((l) => l.startsWith('ATOM'))
      .map((l, i) =>
        [
          'ATOM',
          i + 1,
          l.slice(76, 78).trim(),
          l.slice(12, 16).trim(),
          l.slice(17, 20).trim(),
          'A',
          l.slice(22, 26).trim(),
          l.slice(30, 38).trim(),
          l.slice(38, 46).trim(),
          l.slice(46, 54).trim(),
        ].join(' ')
      )
      .join('\n') +
    '\n#';
  await page.route('**/api/paper-structures?kind=structure&*', (route) =>
    route.fulfill({
      json: {
        id: '2OUG',
        text,
        name: '2OUG.cif',
        source: 'https://www.rcsb.org/structure/2OUG',
        record: null,
      },
    })
  );
  await upload(page);
  await page
    .getByRole('article', { name: 'Publication Text' })
    .getByRole('button', { name: 'View 2OUG In 3D', exact: true })
    .first()
    .click();
  await expect(page.locator('[data-paper-viewer="ready"]')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Original Passage', exact: false })
  ).toHaveAttribute('href', /blob:.*#page=1$/);
  await expect(
    page.getByText(
      'Coordinates loaded, but archive annotations could not be retrieved.',
      { exact: false }
    )
  ).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});
test('invalid and scanned files explain the problem and preserve the current PDF', async ({
  page,
}) => {
  await upload(page);
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
  await page.getByText('Open Another Publication', { exact: true }).click();
  for (const [buffer, expected] of [
    [Buffer.from('Not a PDF'), 'not a readable PDF'],
    [articlePdf([[]]), 'OCR'],
    [
      articlePdf(Array.from({ length: 101 }, () => ['More pages.'])),
      'more than 100 pages',
    ],
  ] as const) {
    await page
      .getByLabel('Article PDF', { exact: true })
      .setInputFiles({ name: 'bad.pdf', mimeType: 'application/pdf', buffer });
    await page.getByRole('button', { name: 'Read PDF', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Interactive Publication Viewer' }).getByRole('alert')).toContainText(expected);
    await expect(
      page.getByRole('heading', { name: 'Protein Conformations', exact: true })
    ).toBeVisible();
  }
});
test('cancelling an upload prevents a delayed PDF from replacing the paper', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/vendor/pdfjs/**/pdf.min.mjs', async (route) => {
    await gate;
    await route.continue();
  });
  await upload(page);
  await expect(page.getByRole('status')).toContainText(
    'Preparing The PDF Reader'
  );
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  release();
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Read PDF', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Publication Text' })
  ).toBeVisible();
});
test('replacing a PDF releases the old file and publication links keep their controls', async ({
  page,
}) => {
  await page.evaluate(() => {
    const revoke = URL.revokeObjectURL;
    (window as unknown as { revoked: string[] }).revoked = [];
    URL.revokeObjectURL = (url) => {
      (window as unknown as { revoked: string[] }).revoked.push(url);
      revoke(url);
    };
  });
  await upload(page);
  const original = page.getByRole('link', {
    name: 'Open Original PDF',
    exact: false,
  });
  await expect(original).toBeVisible();
  const previousUrl = await original.getAttribute('href');
  await page.getByText('Open Another Publication', { exact: true }).click();
  await page.route('**/api/paper-structures?kind=paper&*', (route) =>
    route.fulfill({
      json: {
        paper: {
          title: 'A Linked Publication',
          doi: '10.1234/example',
          pmid: null,
          pmcid: null,
          authors: [],
          journal: '',
          year: '',
          openAccess: false,
        },
        structures: [],
        checks: { primary: 'complete', mentions: 'not_available' },
        warnings: [],
        unresolved: [],
        truncated: false,
        totalPrimary: 0,
        totalMentioned: 0,
        retrievedAt: new Date().toISOString(),
      },
    })
  );
  await page.getByRole('button', { name: 'Paper Link', exact: true }).click();
  await page
    .getByLabel('Paper Link Or Identifier', { exact: true })
    .fill('10.1234/example');
  await page
    .getByRole('button', { name: 'Read Publication', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'A Linked Publication', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Copy Reading Link', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Refresh Paper', exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { revoked: string[] }).revoked
    )
  ).toContain(previousUrl);
});
