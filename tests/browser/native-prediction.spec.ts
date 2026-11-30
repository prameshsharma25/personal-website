import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const endpoint = 'http://127.0.0.1:8766';
const token = 'simulated_test_token_012345678901234567890123';
const id = 'a'.repeat(32);
const pagePath = '/tools/amyloid-inspector';
const workerPath = '**/tools/amyloid-prediction/v1/worker.mjs';

test('a full model stays disabled when its CUDA probe fails, even with browser GPU support', async ({
  page,
}) => {
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `self.onmessage=({data})=>postMessage({type:'ready',requestId:data.requestId,gpu:{vendor:'Test browser GPU'}})`,
    })
  );
  await page.route(`${endpoint}/**`, (route) =>
    route.fulfill({
      json: route.request().url().endsWith('/health')
        ? {
            protocol: 1,
            engines: {
              colabfold: { ready: false, reason: 'No CUDA GPU Found' },
              esmfold2_full: { ready: false, reason: 'No CUDA GPU Found' },
            },
          }
        : [],
    })
  );
  await page.goto(pagePath);
  await page
    .getByText('Connect A Local CUDA GPU For Full Models', { exact: true })
    .click();
  await page.getByLabel('Connection Token', { exact: true }).fill(token);
  await page
    .getByRole('button', { name: 'Connect Local Runner', exact: true })
    .click();
  await expect(
    page.getByText('No CUDA GPU Found', { exact: false }).first()
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Generate Structures From A Sequence' })
    .click();
  await page
    .getByRole('button', { name: 'Full Models On Local GPU', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Generate With Local GPU' })
  ).toBeDisabled();
  await page.getByLabel('Full Prediction Engine').selectOption('esmfold2_full');
  await expect(
    page.getByRole('button', { name: 'Generate With Local GPU' })
  ).toBeDisabled();
});

test('local CUDA enables full prediction without WebGPU, requires search consent, and restores/export/hands off runs', async ({
  page,
}, testInfo) => {
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `self.onmessage=({data})=>postMessage({type:'error',requestId:data.requestId,message:'No WebGPU on this browser.'})`,
    })
  );
  let status = 'paused';
  let created = false;
  let body: Record<string, unknown> = {};
  let requests = 0;
  const snapshot = () => ({
    id,
    engine: 'colabfold',
    status,
    completed: status === 'completed' ? 2 : 1,
    total: 2,
    createdAt: 0,
    elapsedSeconds: 1,
    message:
      status === 'completed'
        ? 'Prediction Completed'
        : status === 'running'
          ? 'Generating On Local GPU'
          : 'Paused',
    records: [
      {
        id: 'sample',
        filename: 'sample.pdb',
        meanPlddt: 80,
        seed: 0,
        model: 1,
      },
    ],
    settings: { sequence: 'ACD', copies: 2, seed_count: 2, seed: 0 },
  });
  await page.route(`${endpoint}/**`, async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe(`Bearer ${token}`);
    requests++;
    const path = new URL(request.url()).pathname;
    if (path === '/health')
      return route.fulfill({
        json: {
          protocol: 1,
          engines: {
            colabfold: {
              ready: true,
              gpu: { name: 'SIMULATED CUDA', backend: 'test' },
            },
            esmfold2_full: {
              ready: true,
              gpu: { name: 'SIMULATED CUDA', backend: 'test' },
            },
          },
        },
      });
    if (path === '/runs' && request.method() === 'POST') {
      body = request.postDataJSON();
      created = true;
      status = 'running';
      return route.fulfill({ json: snapshot() });
    }
    if (path === '/runs')
      return route.fulfill({ json: created ? [snapshot()] : [] });
    if (path.endsWith('/stop')) {
      status = 'paused';
      return route.fulfill({ json: snapshot() });
    }
    if (path.endsWith('/resume')) {
      status = 'completed';
      return route.fulfill({ json: snapshot() });
    }
    if (path.endsWith('/structures'))
      return route.fulfill({ json: [{ name: 'sample.pdb', text: pdb }] });
    if (path.endsWith('/download'))
      return route.fulfill({
        contentType: 'application/zip',
        body: Buffer.from('PK simulated archive'),
      });
    return route.fulfill({ json: snapshot() });
  });
  await page.goto(pagePath);
  await expect(
    page.getByRole('button', { name: 'Generate Structures From A Sequence' })
  ).toBeDisabled();
  expect(requests).toBe(0); // No local network probing before an explicit connection.
  await page
    .getByText('Connect A Local CUDA GPU For Full Models', { exact: true })
    .click();
  await page.getByLabel('Connection Token', { exact: true }).fill(token);
  await page
    .getByRole('button', { name: 'Connect Local Runner', exact: true })
    .click();
  await expect(
    page.getByText('Local GPU Ready', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Generate Structures From A Sequence' })
    .click();
  await expect(
    page.getByRole('region', { name: 'Full Model Prediction' })
  ).toBeVisible();
  await page.getByLabel('Sequence Alignment').selectOption('search');
  await expect(
    page.getByRole('button', { name: 'Generate With Local GPU' })
  ).toBeDisabled();
  await page
    .getByLabel('Allow this sequence to be sent', { exact: false })
    .check();
  await page.getByRole('button', { name: 'Generate With Local GPU' }).click();
  await expect(
    page.getByRole('button', { name: 'Pause Local Prediction' })
  ).toBeEnabled();
  expect(body.models).toEqual([1, 2, 3, 4, 5]);
  expect(body.seed_count).toBe(5);
  expect(body.allow_search).toBe(true);
  await page.getByRole('button', { name: 'Pause Local Prediction' }).click();
  await expect(
    page.getByRole('button', { name: 'Resume Local Prediction' })
  ).toBeEnabled();
  await page.reload();
  await page
    .getByText('Connect A Local CUDA GPU For Full Models', { exact: true })
    .click();
  await expect(
    page.getByLabel('Connection Token', { exact: true })
  ).toHaveValue('');
  await page.getByLabel('Connection Token', { exact: true }).fill(token);
  await page
    .getByRole('button', { name: 'Connect Local Runner', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Generate Structures From A Sequence' })
    .click();
  await page.getByLabel('Saved Prediction Runs').selectOption(id);
  await page.getByRole('button', { name: 'Resume Local Prediction' }).click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Full Model ZIP' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe(
    `amyloid-native-${id}.zip`
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page
    .getByRole('region', { name: 'Full Model Prediction' })
    .screenshot({ path: testInfo.outputPath('native-prediction-mobile.png') });
  await page.getByRole('button', { name: 'Analyze Local Predictions' }).click();
  await expect(
    page.getByRole('button', { name: 'Upload Existing Structures' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#amyloid-upload-panel')).toContainText(
    'sample.pdb'
  );
  await expect(
    page.getByRole('button', { name: 'Analyze On My Device', exact: true })
  ).toBeEnabled();
});

test('reconnecting to an active local run opens the prediction controls automatically', async ({
  page,
}) => {
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `self.onmessage=({data})=>postMessage({type:'error',requestId:data.requestId,message:'No WebGPU'})`,
    })
  );
  const run = {
    id,
    engine: 'esmfold2_full',
    status: 'running',
    completed: 1,
    total: 25,
    createdAt: 0,
    elapsedSeconds: 1,
    message: 'ESMFold2: Seed 1',
    records: [],
    settings: { sequence: 'ACD', copies: 2, seed_count: 25, seed: 0 },
  };
  await page.route(`${endpoint}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json:
        path === '/health'
          ? {
              protocol: 1,
              engines: {
                colabfold: { ready: false, reason: 'Not Installed' },
                esmfold2_full: { ready: true },
              },
            }
          : path === '/runs'
            ? [run]
            : run,
    });
  });
  await page.goto(pagePath);
  await page
    .getByText('Connect A Local CUDA GPU For Full Models', { exact: true })
    .click();
  await page.getByLabel('Connection Token', { exact: true }).fill(token);
  await page
    .getByRole('button', { name: 'Connect Local Runner', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Pause Local Prediction' })
  ).toBeVisible();
  await expect(
    page.getByText('ESMFold2: Seed 1', { exact: true })
  ).toBeVisible();
});

for (const engine of ['af3_no_templates', 'af3_templates'] as const) {
  test(`${engine} requests its native MSA workflow and clears previous ColabFold inputs`, async ({
    page,
  }) => {
    await page.route(workerPath, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `self.onmessage=({data})=>postMessage({type:'error',requestId:data.requestId,message:'No WebGPU'})`,
      })
    );
    let body: Record<string, unknown> | undefined;
    await page.route(`${endpoint}/**`, (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/health')
        return route.fulfill({
          json: {
            protocol: 1,
            engines: Object.fromEntries(
              [
                'colabfold',
                'esmfold2_full',
                'af3_no_templates',
                'af3_templates',
              ].map((name) => [
                name,
                {
                  ready: true,
                  gpu: { name: 'SIMULATED CUDA', backend: 'test' },
                },
              ])
            ),
          },
        });
      if (path === '/runs' && route.request().method() === 'POST') {
        body = route.request().postDataJSON();
        return route.fulfill({
          json: {
            id,
            engine,
            status: 'paused',
            completed: 0,
            total: 25,
            createdAt: 0,
            elapsedSeconds: 0,
            records: [],
            settings: body,
            message: 'AF3: Searching Local Databases With Jackhmmer',
          },
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto(pagePath);
    await page
      .getByText('Connect A Local CUDA GPU For Full Models', { exact: true })
      .click();
    await page.getByLabel('Connection Token', { exact: true }).fill(token);
    await page
      .getByRole('button', { name: 'Connect Local Runner', exact: true })
      .click();
    await expect(
      page.getByText('Local GPU Ready', { exact: true })
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Generate Structures From A Sequence' })
      .click();
    await expect(page.getByLabel('Sequence Alignment')).toHaveValue('search');
    await expect(
      page.getByRole('button', { name: 'Generate With Local GPU' })
    ).toBeDisabled();
    await page.getByLabel('Sequence Alignment').selectOption('upload');
    await page
      .getByLabel('A3M For One Chain')
      .setInputFiles({
        name: 'stale.a3m',
        mimeType: 'text/plain',
        buffer: Buffer.from('>q\nACD\n'),
      });
    await page.getByLabel('Full Prediction Engine').selectOption(engine);
    await expect(page.getByLabel('Sequence Alignment')).toHaveCount(0);
    await expect(
      page.getByLabel('Allow this sequence to be sent', { exact: false })
    ).toHaveCount(0);
    await expect(
      page.getByText('Official AF3 MSA Search', { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel('AF3 Recycles')).toHaveValue('10');
    await page.getByRole('button', { name: 'Generate With Local GPU' }).click();
    await expect.poll(() => body?.engine).toBe(engine);
    expect(body).toMatchObject({
      msa: 'af3',
      templates: engine === 'af3_templates' ? 'search' : 'none',
      a3m: '',
      template_files: [],
      allow_search: false,
      diffusion_samples: 5,
      seed_count: 5,
      recycles: 10,
    });
    await page.getByLabel('Full Prediction Engine').selectOption('colabfold');
    await expect(page.getByLabel('Sequence Alignment')).toHaveValue('search');
    await expect(
      page.getByRole('button', { name: 'Generate With Local GPU' })
    ).toBeDisabled();
  });
}
