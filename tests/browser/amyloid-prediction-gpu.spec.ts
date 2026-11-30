import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// Explicit opt in: downloads model parameters and runs real GPU inference.
test('real GPU prediction exports a valid PDB and flows into real analysis', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.RUN_GPU_PREDICTION !== '1',
    'Set RUN_GPU_PREDICTION=1 on a hardware WebGPU machine.'
  );
  test.setTimeout(600000);
  const engine = process.env.GPU_TEST_ENGINE || 'colabfold';
  expect(['colabfold', 'boltz2', 'esmfold2']).toContain(engine);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools/amyloid-inspector');
  const panel = page.getByRole('region', { name: 'GPU Structure Prediction' });
  await expect(
    page.getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
  ).toBeEnabled({ timeout: 20000 });
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption(engine);
  if (engine === 'colabfold')
    await page
      .getByLabel('ColabFold Checkpoints', { exact: true })
      .selectOption(process.env.GPU_TEST_CHECKPOINT || 'all');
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
  await expect(
    panel.getByText('Prediction Completed', { exact: true })
  ).toBeVisible({ timeout: 400000 });
  await expect(panel.locator('tbody tr')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const file = await download;
  const output = testInfo.outputPath('real-prediction.zip');
  await file.saveAs(output);
  execFileSync('python3', [
    '-c',
    `
import json,sys,zipfile,math
with zipfile.ZipFile(sys.argv[1]) as z:
 engine=sys.argv[2]
 assert z.testzip() is None
 report=json.loads(z.read('prediction-run.json'))
 assert report['state']=='complete' and not report['missing']
 assert len(report['completed'])==1
 assert report['completed'][0]['gpu']['isFallbackAdapter'] is False
 sample=report['completed'][0]['id']
 pdb=z.read(f'{engine}/{sample}.pdb').decode()
 atoms=[line for line in pdb.splitlines() if line.startswith('ATOM  ')]
 assert len({line[21] for line in atoms})==5
 assert all(math.isfinite(float(line[start:start+8])) for line in atoms for start in [30,38,46])
 scores=json.loads(z.read(f'{engine}/{sample}.scores.json'))
 assert len(scores['plddt'])==130 and len(scores['predictedAlignedError'])==16900
`,
    output,
    engine,
  ]);
  await panel.screenshot({
    path: testInfo.outputPath('real-prediction-complete.png'),
  });
  await page
    .getByRole('button', { name: 'Analyze Generated Structures', exact: true })
    .click();
  await page
    .getByLabel('Save Progress On This Device', { exact: true })
    .uncheck();
  await page
    .getByRole('button', { name: 'Analyze On My Device', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Download Local Reports', exact: true })
  ).toBeVisible({ timeout: 150000 });
  await expect(
    page.getByRole('table', { name: 'On-Device Structure Results' })
  ).toContainText(
    `${engine}${engine === 'colabfold' ? '-model-' + (process.env.GPU_TEST_CHECKPOINT || '1') : ''}-seed-0000.pdb`
  );
  expect(errors).toEqual([]);
});
