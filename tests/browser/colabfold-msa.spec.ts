import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { msaArchive } from '../helpers/msa-archive';
const sequence = 'LVFFAEDVGSNKGAIIGLMVGGVVIA';
const pagePath = '/tools/amyloid-inspector';
const api = 'https://api.colabfold.com';
async function openForm(page: Page) {
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  await page.route('**/tools/amyloid-prediction/v1/worker.mjs', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
    import { plannedJobs } from './protocol.mjs';
    self.onmessage=({data})=>{
      const send=(type,extra={})=>postMessage({type,requestId:data.requestId,...extra});
      if(data.type==='probe'){send('ready',{gpu:{vendor:'Test GPU'}});return;}
      if(!data.config.alignmentSource || !data.config.alignment.includes('${sequence.repeat(5)}')){send('error',{message:'Generated MSA missing from prediction input'});return;}
      for(const job of plannedJobs(data.config).filter(j=>j.engine===data.engine)){
        send('sample',{record:{...job,pdb:${JSON.stringify(pdb)},scores:{meanPlddt:35,ptm:.2,iptm:.3,plddt:[],predictedAlignedError:[]},elapsedMs:1000,setupMs:100,gpu:{vendor:'Test'},memory:{}}});
      }
      send('complete');
    };`,
    })
  );
  await page.goto(pagePath);
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  return page.getByRole('region', { name: 'Multiple Sequence Alignment' });
}
async function allowAndSearch(page: Page) {
  await page
    .getByLabel('Allow sending this sequence to ColabFold for MSA search.')
    .check();
  await page
    .getByRole('button', { name: 'Search And Generate MSA', exact: true })
    .click();
}
function json(body: unknown) {
  return {
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(body),
  };
}

test('consent, generated alignment, 25 samples and exact provenance ZIP', async ({
  page,
}, info) => {
  let submissions = 0;
  await page.route(`${api}/**`, (route) => {
    if (route.request().url().endsWith('/ticket/msa')) {
      submissions++;
      const data = new URLSearchParams(route.request().postData()!);
      expect(data.get('q')).toBe(`>101\n${sequence}\n`);
      return route.fulfill(
        json({ status: 'COMPLETE', id: 'msa-browser-test' })
      );
    }
    return route.fulfill({
      contentType: 'application/gzip',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: msaArchive(sequence),
    });
  });
  const msa = await openForm(page);
  await expect(
    page.getByRole('button', { name: 'Search And Generate MSA', exact: true })
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .getByRole('alert')
  ).toContainText('Generate or upload an MSA first');
  expect(submissions).toBe(0);
  await allowAndSearch(page);
  await expect(msa.getByText('MSA Ready', { exact: true })).toBeVisible();
  await expect(msa).toContainText('1 Unique Homolog Row Found');
  await expect(msa).toContainText('6 assembly rows');
  await msa.screenshot({ path: info.outputPath('msa-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await msa.screenshot({ path: info.outputPath('msa-mobile.png') });
  const a3mDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download MSA', exact: true }).click();
  const a3m = await a3mDownload;
  expect(await readFile((await a3m.path())!, 'utf8')).toContain(
    `>101\n${sequence}\n`
  );
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .locator('tbody tr')
  ).toHaveCount(25);
  const downloaded = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const path = (await (await downloaded).path())!;
  const report = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `import json,zipfile,sys
with zipfile.ZipFile(sys.argv[1]) as z:
 r=json.loads(z.read('prediction-run.json'))
 print(json.dumps({'source':r['config']['alignmentSource'],'same':z.read('inputs/alignment.a3m').decode()==r['config']['alignment'],'count':len(r['completed'])}))`,
        path,
      ],
      { encoding: 'utf8' }
    )
  );
  expect(report.same).toBe(true);
  expect(report.count).toBe(25);
  expect(report.source.kind).toBe('colabfold-search');
  expect(submissions).toBe(1);
});

test('persistent cache is reused after reload and can be cleared', async ({
  page,
}) => {
  let submissions = 0;
  await page.route(`${api}/**`, (route) => {
    if (route.request().url().endsWith('/ticket/msa')) {
      submissions++;
      return route.fulfill(
        json({ status: 'COMPLETE', id: 'cached-browser-test' })
      );
    }
    return route.fulfill({
      body: msaArchive(sequence),
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  let msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa.getByText('MSA Ready', { exact: true })).toBeVisible();
  msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa).toContainText('MSA Ready From This Device’s Cache');
  expect(submissions).toBe(1);
  await msa.getByRole('button', { name: 'Clear Saved MSA Cache' }).click();
  await expect(msa).toContainText('Saved MSA Cache Cleared');
  msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa.getByText('MSA Ready', { exact: true })).toBeVisible();
  expect(submissions).toBe(2);
});

test('cancellation and changing the query cannot attach a late alignment', async ({
  page,
}) => {
  let submissions = 0;
  await page.route(`${api}/**`, async (route) => {
    if (route.request().url().endsWith('/ticket/msa')) {
      submissions++;
      await new Promise((r) => setTimeout(r, 1200));
      await route
        .fulfill(json({ status: 'COMPLETE', id: 'stale-test' }))
        .catch(() => {});
      return;
    }
    await route
      .fulfill({
        body: msaArchive(sequence),
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
      .catch(() => {});
  });
  const msa = await openForm(page);
  await allowAndSearch(page);
  await expect.poll(() => submissions).toBe(1);
  await page.getByRole('button', { name: 'Cancel MSA Search' }).click();
  await expect(msa).toContainText('Search Stopped');
  await allowAndSearch(page);
  await expect.poll(() => submissions).toBe(2);
  await page.getByLabel('Protein Sequence', { exact: true }).fill('LLLLL');
  await expect(
    page.getByLabel('Allow sending this sequence to ColabFold for MSA search.')
  ).not.toBeChecked();
  await page.waitForTimeout(1500);
  await expect(msa.getByRole('button', { name: 'Download MSA' })).toHaveCount(
    0
  );
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .getByRole('alert')
  ).toContainText('Generate or upload an MSA first');
});

test('service errors remain actionable; upload and sequence-only modes stay usable', async ({
  page,
}) => {
  let submissions = 0;
  await page.route(`${api}/**`, (route) => {
    submissions++;
    return route.fulfill(json({ status: 'MAINTENANCE' }));
  });
  const msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa.getByRole('alert')).toContainText('maintenance');
  await msa.getByRole('button', { name: 'Upload A3M', exact: true }).click();
  await msa.getByLabel('MSA Alignment', { exact: true }).setInputFiles({
    name: 'bad.a3m',
    mimeType: 'text/plain',
    buffer: Buffer.from('>bad\nAAA\n'),
  });
  await expect(msa.getByRole('alert')).toContainText(
    'must match your sequence'
  );
  await msa.getByLabel('MSA Alignment', { exact: true }).setInputFiles({
    name: 'good.a3m',
    mimeType: 'text/plain',
    buffer: Buffer.from(`>query\n${sequence}\n`),
  });
  await expect(msa).toContainText('Uploaded MSA Ready');
  await msa.getByRole('button', { name: 'Sequence Only', exact: true }).click();
  await expect(msa).toContainText('No MSA search request is sent');
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('esmfold2');
  await expect(msa).toHaveCount(0);
  expect(submissions).toBe(1);
});

test('storage quota failures leave the MSA ready and downloadable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      value: {
        open() {
          throw new DOMException('full', 'QuotaExceededError');
        },
      },
    });
  });
  await page.route(`${api}/**`, (route) =>
    route.request().url().endsWith('/ticket/msa')
      ? route.fulfill(json({ status: 'COMPLETE', id: 'quota-test' }))
      : route.fulfill({
          body: msaArchive(sequence),
          headers: { 'Access-Control-Allow-Origin': '*' },
        })
  );
  const msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa).toContainText('could not be saved to browser storage');
  await expect(
    msa.getByRole('button', { name: 'Download MSA', exact: true })
  ).toBeEnabled();
});

test('live public 2BEG search works through browser CORS', async ({
  page,
}, info) => {
  test.skip(
    process.env.RUN_LIVE_MSA !== '1',
    'Opt in to sending the public 2BEG example to ColabFold.'
  );
  test.setTimeout(360000);
  const msa = await openForm(page);
  await allowAndSearch(page);
  await expect(msa.getByText('MSA Ready', { exact: true })).toBeVisible({
    timeout: 330000,
  });
  await expect(
    msa.getByRole('button', { name: 'Download MSA', exact: true })
  ).toBeEnabled();
  await info.attach('live-msa-status', {
    body: await msa.innerText(),
    contentType: 'text/plain',
  });
});
