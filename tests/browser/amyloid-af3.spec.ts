import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { msaArchive } from '../helpers/msa-archive';
import { combineMsaFiles, prepareGeneratedMsa } from '../../lib/colabfold-msa';

// Exercise the real worker, input mapping, local file loader and export flow.
// Only GPU kernels and the large weight tensors are substituted in these tests.
const sequence = 'LVFFAEDVGSNKGAIIGLMVGGVVIA';
const manifest = {
  formatVersion: 1,
  model: { name: 'alphafold3' },
  tensors: {
    trunk: { dtype: 'float32', shape: [1], byteOffset: 0, file: 'weights.bin' },
  },
};
const files = [
  {
    name: 'manifest.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(manifest)),
  },
  {
    name: 'weights.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(new Float32Array([1]).buffer),
  },
];
async function prepare(
  page: any,
  coverage = 26,
  fillInputs = true,
  generateMsa = false
) {
  const worker = await readFile(
    'public/tools/amyloid-prediction/v1/worker.mjs',
    'utf8'
  );
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  const expectedMsa = generateMsa
    ? prepareGeneratedMsa(
        combineMsaFiles(
          [`>101\n${sequence}\n>hit1\nA${sequence.slice(1)}\n`],
          sequence
        ),
        5
      ).alignment
    : null;
  await page.route('**/tools/amyloid-prediction/v1/worker.mjs', (route: any) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
    Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => ({
      info: { vendor: 'Test Hardware' }, limits: {maxStorageBufferBindingSize:2**30,maxBufferSize:2**30,maxComputeInvocationsPerWorkgroup:1024,maxComputeWorkgroupSizeX:1024},
      requestDevice: async () => ({destroy(){}})
    }) } });\n${worker}`,
    })
  );
  await page.route(
    '**/tools/amyloid-prediction/v1/localfold.mjs',
    (route: any) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `
    export const requestAlphaFoldDevice = async () => ({lost:new Promise(()=>{}),addEventListener(){},destroy(){},queue:{onSubmittedWorkDone:async()=>{}}});
    export const settleGridAttendTiling = () => {};
    export const memoryTotals = () => ({});
    export const buildTemplate = () => ({coverage:{residues:${coverage}}});
    export const loadAf3Weights = (progress, family) => {
      if(family!=='boltz2')throw new Error('AF3 must not use public or Boltz weights');
      return {boltz:true};
    };
    export const releaseModel = () => {};
    export const loadModel = async () => ({weights:{},featureTables:{}});
    export class AlphaFoldUnifiedGpu {
      async predictA3m(a3m){
        if(!a3m.includes(${JSON.stringify(sequence.repeat(5))}))throw new Error('Missing shared MSA');
        if(${generateMsa} && a3m!==${JSON.stringify(expectedMsa)})throw new Error('ColabFold did not receive the generated alignment');
        return {recycles:[{structure:{},confidence:{meanPlddt:50,plddt:Array(130).fill(50),multimerScore:0.5}}]};
      }
    }
    export const predictionToPdb = () => ${JSON.stringify(pdb)};
    class Store {
      constructor(url, manifest, progress, cache, query) {
        if(cache || query) throw new Error('Local weights must not be cached or use query strings');
        this.manifest=manifest;
      }
      prefetch(){}
    }
    const decode=async store=>{
      const url=store.manifest.tensors.trunk.file;
      if(!url.startsWith('blob:')) throw new Error('A weight was not local');
      if(new Float32Array(await (await fetch(url)).arrayBuffer())[0]!==1) throw new Error('Wrong local bytes');
      return {local:true};
    };
    export const localAf3={HttpTensorStore:Store, expectedManifest:()=>(${JSON.stringify(manifest)}), tensorByteLength:()=>4,
      trunkWeights:decode, diffusionWeights:decode, confidenceWeights:decode, atomReference:decode, targetFeatureWeights:decode};
    export async function foldAf3(options){
      if(${generateMsa} && options.alignment!==${JSON.stringify(expectedMsa)})throw new Error('AF3 or Boltz did not receive the generated alignment');
      if(!options.weights.boltz && !options.weights.trunk.local)throw new Error('Wrong model');
      if(options.weights.boltz && options.templates.length)throw new Error('Boltz must not receive the AF3 template');
      if(options.templates.some((t,i)=>t.chain!==i || t.chainId!=='A' || !t.text.startsWith('HEADER')))throw new Error('Wrong template assignment');
      return {pdb:${JSON.stringify(pdb)}, confidence:{meanPlddt:50,plddt:Array(130).fill(50)}, templateCoverage:options.templates.map(()=>({residues:${coverage},of:26}))};
    }
  `,
      })
  );
  await page.route(
    '**/tools/amyloid-prediction/v1/esmfold2.mjs',
    (route: any) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `
      export const loadEsmfold2Weights=async()=>({shape:{},weights:{},language:{megabytes:1}});
      export class GpuBufferAllocator {}
      export const languageModelRunner=()=>({});
      export const foldEsmfold2=async(device,options)=>{
        if(options.alignment || options.templates)throw new Error('ESMFold2 must not receive MSA or templates');
        return {confidence:{plddt:Array(130).fill(0.5)},features:{batch:{}},coordinates:[]};
      };
      export const toDensePositions=()=>[];
      export const spreadOverAtoms=()=>[];
      export const toPdb=()=>${JSON.stringify(pdb)};
      `,
      })
  );
  await page.goto('/tools/amyloid-inspector');
  await page
    .getByRole('button', {
      name: 'Generate Structures From A Sequence',
      exact: true,
    })
    .click();
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('all');
  if (!fillInputs) {
    await page
      .getByRole('button', { name: 'Sequence Only', exact: true })
      .click();
    return;
  }
  await page.getByLabel('Samples Per Model', { exact: true }).fill('1');
  await page
    .getByLabel('AF3 Weight Bundle', { exact: true })
    .setInputFiles(files);
  await page.getByLabel('Template Structure', { exact: true }).setInputFiles({
    name: 'template.pdb',
    mimeType: 'text/plain',
    buffer: Buffer.from('HEADER\n' + pdb),
  });
  if (generateMsa) {
    await page.route('https://api.colabfold.com/**', (route: any) =>
      route.fulfill(
        route.request().url().endsWith('/ticket/msa')
          ? {
              contentType: 'application/json',
              body: JSON.stringify({ status: 'COMPLETE', id: 'all-five-msa' }),
            }
          : { contentType: 'application/gzip', body: msaArchive(sequence) }
      )
    );
    await page
      .getByLabel('Allow sending this sequence to ColabFold for MSA search.')
      .check();
    await page
      .getByRole('button', { name: 'Search And Generate MSA', exact: true })
      .click();
    await expect(page.getByText('MSA Ready', { exact: true })).toBeVisible();
    return;
  }
  await page.getByRole('button', { name: 'Upload A3M', exact: true }).click();
  await page.getByLabel('MSA Alignment', { exact: true }).setInputFiles({
    name: 'input.a3m',
    mimeType: 'text/plain',
    buffer: Buffer.from('>query\n' + sequence + '\n'),
  });
  await expect(
    page.getByRole('button', { name: 'Generate Structures', exact: true })
  ).toBeEnabled();
}

test('Run All Five exports every engine and both AF3 modes with matching seeds, MSA and local weights', async ({
  page,
}, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  const rows = page
    .getByRole('region', { name: 'GPU Structure Prediction' })
    .locator('tbody tr');
  await expect(rows).toHaveCount(5);
  for (const [i, name] of [
    'ColabFold Multimer',
    'Boltz 2',
    'ESMFold2 Experimental 600M',
    'AF3 Without Templates',
    'AF3 With Templates',
  ].entries())
    await expect(rows.nth(i)).toContainText(name);
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const path = testInfo.outputPath('all-five.zip');
  await (await download).saveAs(path);
  execFileSync('python3', [
    '-c',
    `
import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 r=json.loads(z.read('prediction-run.json'))
 assert r['state']=='complete' and not r['missing']
 assert len(r['completed'])==5
 engines=['colabfold','boltz2','esmfold2','af3-no-templates','af3-templates']
 assert r['config']['engines']==engines
 assert [v['engine'] for v in r['completed']]==engines
 assert sum(name.endswith('.pdb') for name in z.namelist())==5
 c,boltz,esm,a,b=r['completed']
 assert c['provenance']['msa']==boltz['provenance']['msa']==a['provenance']['msa']
 assert esm['provenance']['msa']['mode']=='not used by ESMFold2'
 assert all(v['provenance']['template'] is None for v in [c,boltz,esm,a])
 assert a['seed']==b['seed']==0
 assert a['provenance']['msa']==b['provenance']['msa']
 assert a['provenance']['weights']==b['provenance']['weights']
 assert a['provenance']['checkpoint']==b['provenance']['checkpoint']=='alphafold3'
 assert a['provenance']['template'] is None and a['provenance']['templateCoverage']==[]
 assert b['provenance']['template']['name']=='template.pdb'
 assert len(b['provenance']['templateCoverage'])==5
 assert all(v['residues']==26 for v in b['provenance']['templateCoverage'])
 assert not any(name.endswith('.bin') for name in z.namelist())
`,
    path,
  ]);
  await page
    .getByRole('button', { name: 'Analyze Generated Structures', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Analyze On My Device', exact: true })
  ).toBeEnabled();
});

test('selector lists five individual models and Run All Five with required inputs checked before inference', async ({
  page,
}) => {
  await prepare(page, 26, false);
  await expect(
    page.getByText('Browser AF3 uses ColabFold’s MMseqs2 service', {
      exact: false,
    })
  ).toBeVisible();
  const selector = page.getByLabel('Prediction Model', { exact: true });
  await expect(selector.locator('option')).toHaveText([
    'ColabFold Multimer',
    'Boltz 2',
    'ESMFold2 Experimental 600M',
    'AF3 Without Templates',
    'AF3 With Templates',
    'Run All Five',
  ]);
  const weights = page.getByLabel('AF3 Weight Bundle', { exact: true });
  const template = page.getByLabel('Template Structure', { exact: true });
  const checkpoints = page.getByLabel('ColabFold Checkpoints', { exact: true });
  for (const model of [
    'colabfold',
    'boltz2',
    'esmfold2',
    'af3-no-templates',
    'af3-templates',
    'all',
  ]) {
    await selector.selectOption(model);
    await expect(weights).toHaveCount(
      model.startsWith('af3-') || model === 'all' ? 1 : 0
    );
    await expect(template).toHaveCount(
      model === 'af3-templates' || model === 'all' ? 1 : 0
    );
    await expect(checkpoints).toHaveCount(
      model === 'colabfold' || model === 'all' ? 1 : 0
    );
  }
  await expect(
    page.getByText(
      '125 Structures · 25 Per Model · Five Models Run In Sequence',
      { exact: true }
    )
  ).toBeVisible();
  const start = page.getByRole('button', {
    name: 'Generate Structures',
    exact: true,
  });
  const panel = page.getByRole('region', { name: 'GPU Structure Prediction' });
  await page
    .getByRole('button', { name: 'Sequence Only', exact: true })
    .click();
  await start.click();
  await expect(panel.getByRole('alert')).toContainText(
    'requires a PDB or mmCIF template'
  );
  await template.setInputFiles({
    name: 'template.pdb',
    mimeType: 'text/plain',
    buffer: Buffer.from('HEADER\nATOM'),
  });
  await expect(start).toBeEnabled();
  await start.click();
  await expect(panel.getByRole('alert')).toContainText('Select the local AF3');
  await expect(panel.locator('tbody tr')).toHaveCount(0);
  await expect(selector).toBeVisible();
});

test('unmappable templates cannot silently produce a template free result', async ({
  page,
}) => {
  await prepare(page, 0);
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('af3-templates');
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .getByRole('alert')
  ).toContainText('template does not cover');
  await expect(
    page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .locator('tbody tr')
  ).toHaveCount(0);
});

test('ColabFold releases each checkpoint and completes all five models with the same seed', async ({
  page,
}) => {
  await prepare(page);
  const pdb = await readFile('public/tools/amyloid-example/2beg.pdb', 'utf8');
  await page.route('**/tools/amyloid-prediction/v1/localfold.mjs', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export const requestAlphaFoldDevice = async () => ({lost:new Promise(()=>{}),addEventListener(){},destroy(){},queue:{onSubmittedWorkDone:async()=>{}}});
      export const settleGridAttendTiling = () => {};
      export const memoryTotals = () => ({});
      let resident=null, next=1;
      export function releaseModel(family){
        if(resident!==family) throw new Error('Released the wrong checkpoint');
        resident=null;
      }
      export async function loadModel(mode, progress, unused, family){
        const expected=next===1?'multimer':'multimer-'+next;
        if(resident || family!==expected || mode!=='msa') throw new Error('Checkpoint loading order or release is wrong');
        resident=family;next++;
        return {weights:{family},featureTables:{}};
      }
      export const singleSequenceA3m = chains => '>query\\n'+chains.join('');
      export class AlphaFoldUnifiedGpu {
        async predictA3m(a3m, weights, tables, options){
          if(weights.family!==resident || options.randomSeed!==0 || options.recycles!==3)throw new Error('Wrong checkpoint or paired seed');
          return {recycles:[{structure:{},confidence:{meanPlddt:50,plddt:Array(130).fill(50),multimerScore:0.5}}]};
        }
      }
      export const predictionToPdb=()=>${JSON.stringify(pdb)};
    `,
    })
  );
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('colabfold');
  await page
    .getByLabel('ColabFold Checkpoints', { exact: true })
    .selectOption('all');
  await page.getByLabel('Samples Per Model', { exact: true }).fill('5');
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  const rows = page
    .getByRole('region', { name: 'GPU Structure Prediction' })
    .locator('tbody tr');
  await expect(rows).toHaveCount(5);
  for (let i = 0; i < 5; i++)
    await expect(rows.nth(i)).toContainText(`Model ${i + 1}`);
});

test('generated MSA is shared by all four MSA engines with exact SHA256 provenance', async ({
  page,
}, info) => {
  await prepare(page, 26, true, true);
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const path = info.outputPath('generated-all-five.zip');
  await (await download).saveAs(path);
  execFileSync('python3', [
    '-c',
    `
import hashlib,json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 r=json.loads(z.read('prediction-run.json'))
 alignment=z.read('inputs/alignment.a3m')
 digest=hashlib.sha256(alignment).hexdigest()
 assert len(r['completed'])==5
 assert alignment.decode()==r['config']['alignment']
 assert r['settings']['officialAf3DataPipeline'] is False
 for record in r['completed']:
  if record['engine'].startswith('af3-'):
   assert record['provenance']['officialAf3DataPipeline'] is False
  msa=record['provenance']['msa']
  if record['engine']=='esmfold2':
   assert msa['mode']=='not used by ESMFold2' and msa['sha256'] is None
  else:
   assert msa['mode']=='ColabFold MMseqs2 search'
   assert msa['sha256']==digest
   assert msa['source']==r['config']['alignmentSource']
`,
    path,
  ]);
});

for (const engine of ['af3-no-templates', 'af3-templates']) {
  test(`${engine} independently uses the generated MMseqs2 MSA`, async ({
    page,
  }) => {
    await prepare(page, 26, true, true);
    await page
      .getByLabel('Prediction Model', { exact: true })
      .selectOption(engine);
    await page
      .getByRole('button', { name: 'Generate Structures', exact: true })
      .click();
    await expect(
      page.getByText('Prediction Completed', { exact: true })
    ).toBeVisible();
    const rows = page
      .getByRole('region', { name: 'GPU Structure Prediction' })
      .locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(
      engine === 'af3-templates'
        ? 'AF3 With Templates'
        : 'AF3 Without Templates'
    );
  });
}

test('AF3 search failure blocks prediction until an explicit MSA choice', async ({
  page,
}, info) => {
  await prepare(page);
  await page
    .getByLabel('Prediction Model', { exact: true })
    .selectOption('af3-no-templates');
  const msa = page.getByRole('region', { name: 'Multiple Sequence Alignment' });
  await msa.getByRole('button', { name: 'Generate MSA', exact: true }).click();
  await page.route('https://api.colabfold.com/**', (route) =>
    route.fulfill({ json: { status: 'MAINTENANCE' } })
  );
  await msa
    .getByLabel('Allow sending this sequence to ColabFold for MSA search.')
    .check();
  await msa
    .getByRole('button', { name: 'Search And Generate MSA', exact: true })
    .click();
  await expect(msa.getByRole('alert')).toContainText('maintenance');
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  const panel = page.getByRole('region', { name: 'GPU Structure Prediction' });
  await expect(
    panel
      .getByRole('alert')
      .filter({ hasText: 'Generate or upload an MSA first' })
  ).toBeVisible();
  await expect(panel.locator('tbody tr')).toHaveCount(0);
  await msa.getByRole('button', { name: 'Sequence Only', exact: true }).click();
  await page
    .getByRole('button', { name: 'Generate Structures', exact: true })
    .click();
  await expect(
    page.getByText('Prediction Completed', { exact: true })
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Predictions ZIP', exact: true })
    .click();
  const path = info.outputPath('explicit-sequence-only.zip');
  await (await download).saveAs(path);
  execFileSync('python3', [
    '-c',
    `
import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 r=json.loads(z.read('prediction-run.json'))
 assert 'inputs/alignment.a3m' not in z.namelist()
 assert len(r['completed'])==1
 p=r['completed'][0]['provenance']
 assert p['msa']=={'mode':'single sequence','sha256':None}
 assert p['officialAf3DataPipeline'] is False
 assert p['template'] is None
`,
    path,
  ]);
});
