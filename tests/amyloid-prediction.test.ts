import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXAMPLE,
  validateConfig,
  plannedJobs,
  adapterProblem,
  hardwareAdapter,
  validatePdb,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import {
  PredictionSession,
  predictionArchiveEntries,
  type PredictionConfig,
  type PredictionRecord,
} from '../lib/amyloid-prediction';
const config: PredictionConfig = {
  sequence: EXAMPLE.sequence,
  copies: 5,
  samples: 2,
  seed: 0,
  engines: ['colabfold', 'boltz2'],
  colabfoldModels: [1],
};
const pdb = readFileSync('public/tools/amyloid-example/2beg.pdb', 'utf8');
const record = (
  engine: 'colabfold' | 'boltz2' | 'esmfold2',
  seed: number
): PredictionRecord => ({
  id: `${engine}${engine === 'colabfold' ? '-model-1' : ''}-seed-${String(seed).padStart(4, '0')}`,
  checkpoint: engine === 'colabfold' ? 1 : null,
  engine,
  seed,
  pdb,
  scores: {
    meanPlddt: 35,
    ptm: 0.2,
    iptm: 0.3,
    plddt: [],
    predictedAlignedError: [],
    selectedRecycle: 3,
  },
  elapsedMs: 100,
  setupMs: 20,
  gpu: { vendor: 'test' },
  memory: {},
  startedAt: '2026-11-29T00:00:00Z',
  completedAt: '2026-11-29T00:00:01Z',
});
class FakeWorker {
  onmessage: any;
  onerror: any;
  onmessageerror: any;
  request: any;
  terminated = false;
  postMessage(request: any) {
    this.request = request;
  }
  terminate() {
    this.terminated = true;
  }
  send(data: any) {
    this.onmessage({ data: { requestId: this.request.requestId, ...data } });
  }
}
function session() {
  const workers: FakeWorker[] = [];
  const controller = new PredictionSession(
    () => {},
    () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    }
  );
  return { controller, workers };
}

test('example exactly matches the five chain input fixture', () =>
  validatePdb(pdb, config));
test('FASTA normalization preserves a single sequence and planning gives 25 distinct seeds per engine', () => {
  const valid = validateConfig({
    ...config,
    sequence: `>test\n${EXAMPLE.sequence.toLowerCase()}\n`,
    samples: 25,
  });
  assert.equal(valid.sequence, EXAMPLE.sequence);
  assert.equal(plannedJobs(valid).length, 50);
  assert.equal(new Set(plannedJobs(valid).map((x) => x.id)).size, 50);
});
test('invalid sequences, dimensions, models, and seed overflow cannot start a batch', () => {
  for (const invalid of [
    { sequence: 'AAA*' },
    { sequence: 'AAA:AAA' },
    { sequence: 'AAAX' },
    { sequence: '>one\nAAA\n>two\nAAA' },
    { sequence: 'A'.repeat(129), copies: 2 },
    { copies: 1 },
    { copies: 2.5 },
    { samples: 26 },
    { samples: 0 },
    { seed: NaN },
    { seed: -1 },
    { seed: 2147483647, samples: 2 },
    { engines: [] },
    { engines: ['colabfold', 'colabfold'] },
    { engines: ['af3'] },
  ])
    assert.throws(() => validateConfig({ ...config, ...invalid }));
  assert.equal(
    validateConfig({ ...config, sequence: 'A'.repeat(128), copies: 2 }).sequence
      .length,
    128
  );
});
test('absent, software and insufficient GPUs are rejected before loading a model', async () => {
  const good = {
    info: { vendor: 'apple' },
    limits: {
      maxStorageBufferBindingSize: 2 ** 30,
      maxBufferSize: 2 ** 30,
      maxComputeInvocationsPerWorkgroup: 1024,
      maxComputeWorkgroupSizeX: 1024,
    },
  };
  assert.equal(adapterProblem(good), null);
  assert.match(adapterProblem(null)!, /No compatible/);
  assert.match(
    adapterProblem({ ...good, isFallbackAdapter: true })!,
    /software/
  );
  assert.match(
    adapterProblem({ ...good, info: { isFallbackAdapter: true } })!,
    /software/
  );
  assert.match(
    adapterProblem({ ...good, info: { description: 'SwiftShader' } })!,
    /software/
  );
  assert.match(
    adapterProblem({
      ...good,
      limits: { ...good.limits, maxComputeInvocationsPerWorkgroup: 256 },
    })!,
    /limits/
  );
  await assert.rejects(hardwareAdapter(null), /WebGPU is unavailable/);
  await assert.rejects(
    hardwareAdapter({ requestAdapter: async () => null }),
    /No compatible/
  );
});
test('invalid coordinates, missing backbones and wrong chains are not published as predictions', () => {
  assert.throws(
    () => validatePdb(pdb, { ...config, copies: 4 }),
    /chain count/
  );
  assert.throws(
    () => validatePdb(pdb, { ...config, sequence: 'AAA' }),
    /sequence/
  );
  assert.throws(
    () =>
      validatePdb(
        pdb
          .split('\n')
          .filter(
            (l) => !(l.startsWith('ATOM') && l.slice(12, 16).trim() === 'N')
          )
          .join('\n'),
        config
      ),
    /backbone/
  );
  const bad = pdb
    .split('\n')
    .map((l) =>
      l.startsWith('ATOM') ? l.slice(0, 30) + '     NaN' + l.slice(38) : l
    )
    .join('\n');
  assert.throws(() => validatePdb(bad, config), /nonfinite/);
});
test('pause retains completed samples, ignores late messages, resumes missing seeds and switches engines', () => {
  const { controller, workers } = session();
  try {
    controller.start(config);
    const first = workers[0];
    first.send({ type: 'sample', record: record('colabfold', 0) });
    controller.stop();
    assert.equal(first.terminated, true);
    assert.equal(controller.snapshot.state, 'paused');
    first.send({ type: 'sample', record: record('colabfold', 1) });
    assert.equal(controller.snapshot.records.length, 1);
    controller.resume();
    assert.deepEqual(workers[1].request.completed, [
      'colabfold-model-1-seed-0000',
    ]);
    workers[1].send({ type: 'sample', record: record('colabfold', 1) });
    workers[1].send({ type: 'complete' });
    assert.equal(workers[1].terminated, true);
    assert.equal(workers[2].request.engine, 'boltz2');
    for (const seed of [0, 1])
      workers[2].send({ type: 'sample', record: record('boltz2', seed) });
    workers[2].send({ type: 'complete' });
    assert.equal(controller.snapshot.state, 'complete');
    assert.equal(controller.snapshot.records.length, 4);
  } finally {
    controller.dispose();
  }
});
test('GPU loss and premature completion preserve partial results and remain resumable', () => {
  const { controller, workers } = session();
  try {
    controller.start(config);
    workers[0].send({ type: 'sample', record: record('colabfold', 0) });
    workers[0].send({ type: 'error', message: 'GPU connection lost' });
    assert.equal(controller.snapshot.state, 'failed');
    assert.equal(controller.snapshot.records.length, 1);
    controller.resume();
    workers[1].send({ type: 'complete' });
    assert.equal(controller.snapshot.state, 'failed');
    assert.match(controller.snapshot.error, /before all/);
  } finally {
    controller.dispose();
  }
});
test('duplicate outputs, invalid messages and overlapping starts cannot inflate completed count', () => {
  const { controller, workers } = session();
  try {
    controller.start(config);
    assert.throws(() => controller.start(config), /already running/);
    workers[0].send({ type: 'sample', record: record('colabfold', 0) });
    workers[0].send({ type: 'sample', record: record('colabfold', 0) });
    assert.equal(controller.snapshot.state, 'failed');
    assert.equal(controller.snapshot.records.length, 1);
    controller.resume();
    workers[1].send({ type: 'sample', record: record('boltz2', 0) });
    assert.match(controller.snapshot.error, /Unexpected/);
  } finally {
    controller.dispose();
  }
});
test('partial exports preserve scores and exact provenance and explicitly list missing samples', () => {
  const { controller, workers } = session();
  try {
    controller.start(config);
    workers[0].send({ type: 'sample', record: record('colabfold', 0) });
    controller.stop();
    const entries = new Map(
      predictionArchiveEntries(controller.snapshot, { revision: 'test' })
    );
    assert.equal(entries.get('colabfold/colabfold-model-1-seed-0000.pdb'), pdb);
    assert.ok(entries.has('colabfold/colabfold-model-1-seed-0000.scores.json'));
    const manifest = JSON.parse(entries.get('prediction-run.json')!);
    assert.equal(manifest.missing.length, 3);
    assert.equal(manifest.completed.length, 1);
    assert.equal(manifest.settings.msa, 'single sequence');
    assert.match(entries.get('README.txt')!, /do not include geometry/);
  } finally {
    controller.dispose();
  }
});

test('three engines complete and export the experimental ESMFold2 identity and settings', () => {
  const { controller, workers } = session();
  try {
    controller.start({
      ...config,
      samples: 1,
      engines: ['colabfold', 'boltz2', 'esmfold2'],
    });
    for (const [index, engine] of (
      ['colabfold', 'boltz2', 'esmfold2'] as const
    ).entries()) {
      assert.equal(workers[index].request.engine, engine);
      workers[index].send({ type: 'sample', record: record(engine, 0) });
      workers[index].send({ type: 'complete' });
    }
    assert.equal(controller.snapshot.state, 'complete');
    const entries = new Map(
      predictionArchiveEntries(controller.snapshot, { revision: 'test' })
    );
    assert.ok(entries.has('esmfold2/esmfold2-seed-0000.pdb'));
    const manifest = JSON.parse(entries.get('prediction-run.json')!);
    assert.equal(manifest.completed.length, 3);
    assert.equal(manifest.missing.length, 0);
    assert.match(manifest.settings.esmfold2LanguageModel, /600M/);
    assert.equal(manifest.settings.officialAf3DataPipeline, undefined);
    assert.match(manifest.settings.esmfold2ConfidenceHead, /Synthyra/);
    assert.match(entries.get('README.txt')!, /not the ESMC 6B/);
  } finally {
    controller.dispose();
  }
});

test('ColabFold uses five checkpoints with five shared seeds and unique sample identities', () => {
  const jobs = plannedJobs({
    ...config,
    colabfoldModels: undefined,
    samples: 25,
    engines: ['colabfold'],
  });
  assert.equal(jobs.length, 25);
  assert.equal(new Set(jobs.map((job) => job.id)).size, 25);
  for (let checkpoint = 1; checkpoint <= 5; checkpoint++)
    assert.deepEqual(
      jobs
        .filter((job) => job.checkpoint === checkpoint)
        .map((job) => job.seed),
      [0, 1, 2, 3, 4]
    );
  const subset = plannedJobs({
    ...config,
    colabfoldModels: [5, 2],
    samples: 3,
    engines: ['colabfold'],
  });
  assert.deepEqual(
    subset.map((job) => [job.checkpoint, job.seed]),
    [
      [2, 0],
      [2, 1],
      [5, 0],
    ]
  );
  for (const colabfoldModels of [[], [0], [6], [1, 1], [1.5]])
    assert.throws(() => validateConfig({ ...config, colabfoldModels }));
});

test('AF3 modes share seeds and the same MSA while only the template mode retains a template', () => {
  const paired = validateConfig({
    ...config,
    engines: ['af3-no-templates', 'af3-templates'],
    alignment: `>query\n${EXAMPLE.sequence}\n`,
    template: { name: 'template.pdb', text: pdb, chainId: 'A' },
  });
  const jobs = plannedJobs(paired);
  assert.deepEqual(
    jobs.slice(0, 2).map((job) => job.seed),
    jobs.slice(2).map((job) => job.seed)
  );
  assert.equal(paired.alignment.split('\n')[1], EXAMPLE.sequence.repeat(5));
  assert.equal(
    validateConfig({ ...paired, engines: ['af3-no-templates'] }).template,
    undefined
  );
  assert.throws(
    () => validateConfig({ ...paired, template: null }),
    /requires/
  );
  assert.throws(
    () =>
      validateConfig({
        ...paired,
        template: { ...paired.template, chainId: '' },
      }),
    /requires/
  );
});

test('AF3 requires local weights; paused runs retain them without exporting weight bytes', () => {
  const { controller, workers } = session();
  const input = {
    ...config,
    samples: 1,
    engines: ['af3-no-templates'] as const,
  };
  const files = [
    new File(['{"test":true}'], 'manifest.json'),
    new File(['private weight bytes'], 'weights.bin'),
  ];
  try {
    assert.throws(
      () => controller.start({ ...input, engines: [...input.engines] }),
      /local AF3/
    );
    assert.equal(workers.length, 0);
    controller.start(
      { ...input, engines: [...input.engines] },
      { af3WeightFiles: files }
    );
    assert.deepEqual(workers[0].request.af3WeightFiles, files);
    controller.stop();
    controller.resume();
    assert.deepEqual(workers[1].request.af3WeightFiles, files);
    workers[1].send({
      type: 'sample',
      record: {
        ...record('boltz2', 0),
        id: 'af3-no-templates-seed-0000',
        engine: 'af3-no-templates',
        provenance: {
          checkpoint: 'alphafold3',
          weights: { sha256: { 'weights.bin': 'example-hash' } },
        },
      },
    });
    workers[1].send({ type: 'complete' });
    assert.equal(controller.snapshot.state, 'complete');
    const entries = predictionArchiveEntries(controller.snapshot, {});
    assert.equal(
      JSON.stringify(entries).includes('private weight bytes'),
      false
    );
    assert.equal(JSON.stringify(entries).includes('example-hash'), true);
    const report = JSON.parse(new Map(entries).get('prediction-run.json')!);
    assert.equal(report.settings.officialAf3DataPipeline, false);
    assert.match(
      new Map(entries).get('README.txt')!,
      /does not run the official AF3 Jackhmmer data pipeline/
    );
    controller.reset();
    controller.start(config);
    assert.equal(workers[2].request.af3WeightFiles, undefined);
  } finally {
    controller.dispose();
  }
});

test('all five engines plan, resume and export 125 samples without sharing AF3 weights with other engines', () => {
  const { controller, workers } = session();
  const input: PredictionConfig = {
    ...config,
    samples: 25,
    engines: [
      'colabfold',
      'boltz2',
      'esmfold2',
      'af3-no-templates',
      'af3-templates',
    ],
    colabfoldModels: [1, 2, 3, 4, 5],
    template: { name: 'template.pdb', text: pdb, chainId: 'A' },
  };
  const files = [
    new File(['{}'], 'manifest.json'),
    new File(['private weights'], 'weights.bin'),
  ];
  try {
    assert.throws(
      () => controller.start({ ...input, template: undefined }),
      /requires/
    );
    assert.throws(() => controller.start(input), /local AF3/);
    assert.equal(workers.length, 0);
    const jobs = plannedJobs(validateConfig(input));
    assert.equal(jobs.length, 125);
    assert.equal(new Set(jobs.map((job) => job.id)).size, 125);
    controller.start(input, { af3WeightFiles: files });
    for (const engine of input.engines) {
      let worker = workers.at(-1)!;
      assert.equal(worker.request.engine, engine);
      assert.deepEqual(
        worker.request.af3WeightFiles,
        engine.startsWith('af3-') ? files : undefined
      );
      const engineJobs = jobs.filter((job) => job.engine === engine);
      assert.equal(engineJobs.length, 25);
      for (const [i, job] of engineJobs.entries()) {
        worker.send({
          type: 'sample',
          record: { ...record('boltz2', job.seed), ...job },
        });
        if (engine === 'af3-templates' && i === 4) {
          controller.stop();
          controller.resume();
          worker = workers.at(-1)!;
          assert.equal(worker.request.engine, engine);
          assert.deepEqual(worker.request.af3WeightFiles, files);
          assert.equal(worker.request.completed.length, 105);
        }
      }
      worker.send({ type: 'complete' });
    }
    assert.equal(controller.snapshot.state, 'complete');
    assert.equal(controller.snapshot.records.length, 125);
    const entries = new Map(predictionArchiveEntries(controller.snapshot, {}));
    const report = JSON.parse(entries.get('prediction-run.json')!);
    assert.equal(report.missing.length, 0);
    for (const engine of input.engines)
      assert.equal(
        [...entries.keys()].filter(
          (key) => key.startsWith(engine + '/') && key.endsWith('.pdb')
        ).length,
        25
      );
    assert.equal(
      JSON.stringify([...entries]).includes('private weights'),
      false
    );
  } finally {
    controller.dispose();
  }
});
