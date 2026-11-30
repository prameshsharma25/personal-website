import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const workerPath = '**/tools/amyloid-prediction/v1/worker.mjs';
const pagePath = '/tools/amyloid-inspector';

test('software adapters cannot enable prediction', async ({ page }) => {
  const worker = await readFile(
    'public/tools/amyloid-prediction/v1/worker.mjs',
    'utf8'
  );
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
    Object.defineProperty(navigator, 'gpu', {value: {requestAdapter: async () => ({
      info: {vendor: 'Google', description: 'SwiftShader'}, isFallbackAdapter: true
    })}});
    ${worker}`,
    })
  );
  await page.goto(pagePath);
  await expect(
    page
      .locator('#prediction-gpu-status')
      .getByText('GPU Unavailable', { exact: true })
  ).toBeVisible();
  await expect(
    page
      .locator('#prediction-gpu-status')
      .getByText(
        'A software GPU was detected. Prediction requires a hardware GPU.'
      )
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Generate Structures', exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
  ).toBeDisabled();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeVisible();
});

test('invalid input never starts inference and GPU errors retain exportable samples', async ({
  page,
}, testInfo) => {
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
    import { plannedJobs } from './protocol.mjs';
    const pdb=${JSON.stringify(pdb)};
    self.onmessage=async({data})=>{
      const send=(type,extra={})=>postMessage({type,requestId:data.requestId,...extra});
      if(data.type==='probe'){send('ready',{gpu:{vendor:'Test GPU'}});return;}
      const jobs = plannedJobs(data.config).filter(job => job.engine === data.engine);
      for(const [i, job] of jobs.entries()){
        const { seed, id, checkpoint } = job;
        if(data.completed.includes(id))continue;
        if(i===1 && !data.completed.length){send('error',{message:'GPU connection lost. Completed samples are retained.'});return;}
        send('sample',{record:{id,engine:data.engine,seed,checkpoint,pdb,scores:{meanPlddt:35,ptm:.2,iptm:.3,plddt:[],predictedAlignedError:[]},elapsedMs:1000,setupMs:100,gpu:{vendor:'Test'},memory:{}}});
      }
      send('complete');
    };`,
    })
  );
  await page.goto(pagePath);
  await expect(
    page.getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
  ).toBeEnabled();
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  const panel = page.getByRole('region', { name: 'GPU Structure Prediction' });
  await panel.screenshot({
    path: testInfo.outputPath('gpu-prediction-desktop.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await panel.screenshot({
    path: testInfo.outputPath('gpu-prediction-mobile.png'),
  });
  await page.getByLabel('Protein Sequence', { exact: true }).fill('INVALID!');
  if (
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .count()
  )
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .click();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(panel.getByRole('alert')).toContainText(
    '20 standard amino acid letters'
  );
  await expect(
    page
      .locator('#prediction-gpu-status')
      .getByText('GPU Active', { exact: true })
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Use 2BEG Example', exact: true })
    .click();
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('colabfold');
  await page.getByLabel('Samples Per Model', { exact: true }).fill('2');
  if (
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .count()
  )
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .click();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(panel.getByRole('alert')).toContainText('GPU connection lost');
  await expect(panel.locator('tbody tr')).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Download Predictions ZIP', exact: true })
  ).toBeEnabled();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Upload Existing Structures' })
    .click();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: 'Resume Prediction', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  await expect(panel.locator('tbody tr')).toHaveCount(2);
});

test('no GPU leaves existing analysis usable and never downloads model code or weights', async ({
  page,
}) => {
  const worker = await readFile(
    'public/tools/amyloid-prediction/v1/worker.mjs',
    'utf8'
  );
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `Object.defineProperty(navigator,'gpu',{value:undefined});\n${worker}`,
    })
  );
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/localfold.mjs|esmfold2.mjs|huggingface.co/.test(request.url()))
      modelRequests.push(request.url());
  });
  await page.goto(pagePath);
  await expect(
    page
      .locator('#prediction-gpu-status')
      .getByText('GPU Unavailable', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Generate Structures', exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeEnabled();
  expect(modelRequests).toEqual([]);
});

test('generate, pause, resume, export and hand over a batch without a page reload', async ({
  page,
}) => {
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  await page.route(workerPath, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
    import { plannedJobs } from './protocol.mjs';
    const pdb=${JSON.stringify(pdb)};
    self.onmessage=async({data})=>{
      const send=(type,extra={})=>postMessage({type,requestId:data.requestId,...extra});
      if(data.type==='probe'){send('ready',{gpu:{vendor:'Test GPU'}});return;}
      const jobs = plannedJobs(data.config).filter(job => job.engine === data.engine);
      for(const [i, job] of jobs.entries()){
        const { seed, id, checkpoint } = job;
        if(data.completed.includes(id))continue;
        send('sample-start',{job:{id}});await new Promise(r=>setTimeout(r,800));
        send('sample',{record:{id,engine:data.engine,seed,checkpoint,pdb,scores:{meanPlddt:35,ptm:.2,iptm:.3,plddt:[],predictedAlignedError:[]},elapsedMs:1000,setupMs:100,gpu:{vendor:'Test'},memory:{}}});
      }
      send('complete');
    };`,
    })
  );
  await page.goto(pagePath);
  await expect(
    page.getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
  ).toBeEnabled();
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await page.getByLabel('Samples Per Model', { exact: true }).fill('4');
  if (
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .count()
  )
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .click();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page
      .locator('#prediction-gpu-status')
      .getByText('GPU Active', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeDisabled();
  await expect(page.getByText('1 / 4 Samples', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Pause Prediction', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Paused', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Upload Existing Structures' })
    .click();
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: 'Resume Prediction', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .locator('tbody tr')
  ).toHaveCount(4);
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const file = await download;
  expect(await file.failure()).toBeNull();
  expect(file.suggestedFilename()).toBe('amyloid-predictions-4-samples.zip');
  await page
    .getByRole('button', { name: 'Analyze Generated Structures', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Analyze On My Device', exact: true })
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Upload Existing Structures' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .locator('tbody tr')
  ).toHaveCount(4);
  await expect(
    page.getByText(/4 generated structures selected below/)
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
});

test('GPU retry gates the choice cards and ESMFold2 can hand off a sample', async ({
  page,
}, testInfo) => {
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  let probes = 0;
  await page.route(workerPath, (route) => {
    const unavailable = ++probes === 1;
    return route.fulfill({
      contentType: 'text/javascript',
      body: `
      self.onmessage=async({data})=>{
        const send=(type,extra={})=>postMessage({type,requestId:data.requestId,...extra});
        if(data.type==='probe') {
          await new Promise(r=>setTimeout(r,500));
          send(${JSON.stringify(unavailable ? 'error' : 'ready')},${JSON.stringify(unavailable ? { message: 'GPU temporarily unavailable.' } : { gpu: { vendor: 'Test GPU' } })});
          return;
        }
        const seed=data.config.seed,id=data.engine+'-seed-'+String(seed).padStart(4,'0');
        send('sample',{record:{id,engine:data.engine,seed,pdb:${JSON.stringify(pdb)},scores:{meanPlddt:52,ptm:.2,iptm:.3,plddt:[],predictedAlignedError:[]},elapsedMs:1000,setupMs:100,gpu:{vendor:'Test'},memory:{}}});
        send('complete');
      };
    `,
    });
  });
  await page.goto(pagePath);
  const generate = page.getByRole('button', {
    name: 'Generate Structures From A Sequence',
    exact: true,
  });
  const upload = page.getByRole('button', {
    name: 'Upload Existing Structures',
    exact: true,
  });
  await expect(
    page.getByText('GPU temporarily unavailable.', { exact: true }).first()
  ).toBeVisible();
  await expect(generate).toBeDisabled();
  await page
    .locator('#prediction-gpu-status')
    .getByRole('button', { name: 'Check GPU Again' })
    .click();
  await expect(page.locator('#prediction-gpu-status')).toContainText(
    'Checking GPU'
  );
  await expect(generate).toBeDisabled();
  await expect(upload).toBeEnabled();
  await expect(generate).toBeEnabled();
  const choices = page.getByRole('group', { name: 'Start Your Analysis' });
  await choices.screenshot({
    path: testInfo.outputPath('split-cards-desktop.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await choices.screenshot({
    path: testInfo.outputPath('split-cards-mobile.png'),
  });
  await generate.click();
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('esmfold2');
  await page.getByLabel('Samples Per Model', { exact: true }).fill('1');
  if (
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .count()
  )
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .click();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  const panel = page.getByRole('region', { name: 'GPU Structure Prediction' });
  await expect(
    panel.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  await expect(panel.locator('tbody tr')).toContainText(
    'ESMFold2 Experimental 600M'
  );
  await page
    .getByRole('button', { name: 'Analyze Generated Structures', exact: true })
    .click();
  await expect(upload).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByLabel('Choose Structures', { exact: true })
  ).toBeVisible();
  await expect(page.locator('#amyloid-upload-panel')).toContainText(
    'esmfold2-seed-0000.pdb'
  );
});
