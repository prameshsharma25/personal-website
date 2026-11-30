import type { MsaSource } from './colabfold-msa';
import {
  plannedJobs,
  validateConfig,
  validatePdb,
  needsAf3Weights,
  validateWeightFiles,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';

export type PredictionEngine =
  | 'colabfold'
  | 'boltz2'
  | 'esmfold2'
  | 'af3-no-templates'
  | 'af3-templates';
export type PredictionConfig = {
  sequence: string;
  copies: number;
  samples: number;
  seed: number;
  engines: PredictionEngine[];
  colabfoldModels?: number[];
  alignment?: string;
  alignmentSource?: MsaSource;
  template?: { name: string; text: string; chainId: string };
};
export type PredictionRecord = {
  id: string;
  engine: PredictionEngine;
  seed: number;
  checkpoint?: number | null;
  provenance?: Record<string, unknown>;
  pdb: string;
  elapsedMs: number;
  setupMs: number;
  startedAt: string;
  completedAt: string;
  gpu: Record<string, unknown>;
  memory: Record<string, number>;
  scores: {
    meanPlddt: number;
    ptm: number | null;
    iptm: number | null;
    plddt: number[];
    predictedAlignedError: number[];
    selectedRecycle: number | null;
  };
};
export type PredictionSnapshot = {
  state: 'idle' | 'running' | 'paused' | 'complete' | 'failed';
  config: PredictionConfig | null;
  records: PredictionRecord[];
  message: string;
  error: string;
  fraction: number;
  current: string;
};
export const INITIAL_PREDICTION: PredictionSnapshot = {
  state: 'idle',
  config: null,
  records: [],
  message: '',
  error: '',
  fraction: 0,
  current: '',
};
type WorkerLike = Pick<
  Worker,
  'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'
>;

/** One GPU worker per engine. Completed outputs survive stops and retries. */
export class PredictionSession {
  snapshot: PredictionSnapshot = { ...INITIAL_PREDICTION };
  private worker: WorkerLike | null = null;
  private generation = 0;
  private af3WeightFiles: File[] = [];
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  constructor(
    private notify: (snapshot: PredictionSnapshot) => void,
    private createWorker: () => WorkerLike = () =>
      new Worker('/tools/amyloid-prediction/v1/worker.mjs', { type: 'module' })
  ) {}
  private update(patch: Partial<PredictionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify(this.snapshot);
  }
  private release() {
    ++this.generation;
    this.worker?.terminate();
    this.worker = null;
    if (this.watchdog) clearTimeout(this.watchdog);
  }
  private watch() {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(
      () =>
        this.fail(
          'The GPU worker stopped responding. Completed samples are retained. Try resuming the batch.'
        ),
      600000
    );
  }
  private fail(error: string) {
    this.release();
    this.update({
      state: 'failed',
      error,
      message: 'Prediction Stopped',
      current: '',
      fraction: 0,
    });
  }
  start(input: PredictionConfig, assets: { af3WeightFiles?: File[] } = {}) {
    if (this.snapshot.state === 'running')
      throw new Error('A prediction batch is already running.');
    const config = validateConfig(input) as PredictionConfig;
    if (needsAf3Weights(config.engines))
      validateWeightFiles(assets.af3WeightFiles);
    this.af3WeightFiles = assets.af3WeightFiles ?? [];
    this.release();
    this.update({
      ...INITIAL_PREDICTION,
      config,
      records: [],
      state: 'running',
    });
    this.next();
  }
  resume() {
    if (
      !this.snapshot.config ||
      !['paused', 'failed'].includes(this.snapshot.state)
    )
      return;
    this.update({ state: 'running', error: '' });
    this.next();
  }
  stop() {
    if (this.snapshot.state !== 'running') return;
    this.release();
    this.update({
      state: 'paused',
      message: 'Prediction Paused',
      current: '',
      fraction: 0,
    });
  }
  reset() {
    this.release();
    this.af3WeightFiles = [];
    this.update({ ...INITIAL_PREDICTION, records: [] });
  }
  dispose() {
    this.release();
    this.af3WeightFiles = [];
    this.notify = () => {};
  }
  private next() {
    const { config, records } = this.snapshot;
    const remaining = plannedJobs(config).filter(
      (job) => !records.some((record) => record.id === job.id)
    );
    this.release();
    if (!remaining.length) {
      this.update({
        state: 'complete',
        message: 'Prediction Completed',
        current: '',
        fraction: 1,
      });
      return;
    }
    const engine = remaining[0].engine;
    const generation = this.generation;
    this.update({
      message: 'Preparing GPU',
      fraction: 0,
      current: remaining[0].id,
    });
    try {
      const worker = this.createWorker();
      this.worker = worker;
      this.watch();
      worker.onmessage = ({ data }) => {
        if (
          generation !== this.generation ||
          data.requestId !== String(generation)
        )
          return;
        this.watch();
        if (data.type === 'error') {
          this.fail(data.message || 'Prediction failed.');
          return;
        }
        if (data.type === 'status')
          this.update({
            message: data.message,
            fraction: Number.isFinite(data.fraction)
              ? Math.max(0, Math.min(1, data.fraction))
              : 0,
          });
        if (data.type === 'sample-start')
          this.update({ current: data.job.id, fraction: 0 });
        if (data.type === 'sample') {
          try {
            const record = data.record as PredictionRecord;
            if (
              record.engine !== engine ||
              !remaining.some(
                (job) =>
                  job.id === record.id &&
                  job.seed === record.seed &&
                  (job.checkpoint ?? null) === (record.checkpoint ?? null)
              )
            )
              throw new Error('Unexpected prediction output.');
            if (this.snapshot.records.some((done) => done.id === record.id))
              throw new Error('Duplicate prediction output.');
            validatePdb(record.pdb, config);
            if (!Number.isFinite(record.scores?.meanPlddt))
              throw new Error('Invalid prediction confidence.');
            this.update({
              records: [...this.snapshot.records, record],
              fraction: 0,
            });
          } catch (error) {
            this.fail(
              error instanceof Error
                ? error.message
                : 'Invalid prediction output.'
            );
          }
        }
        if (data.type === 'complete') {
          const expected = remaining.filter((job) => job.engine === engine);
          if (
            expected.some(
              (job) =>
                !this.snapshot.records.some((record) => record.id === job.id)
            )
          ) {
            this.fail(
              'The engine stopped before all requested samples were returned. Resume to finish the missing samples.'
            );
            return;
          }
          this.next();
        }
      };
      worker.onerror = () => {
        if (generation === this.generation)
          this.fail(
            'The prediction worker could not run. Check GPU support and your connection, then resume.'
          );
      };
      worker.onmessageerror = () => {
        if (generation === this.generation)
          this.fail(
            'A prediction output could not be read. Resume to retry the unfinished sample.'
          );
      };
      worker.postMessage({
        type: 'run',
        requestId: String(generation),
        config,
        engine,
        ...(needsAf3Weights([engine])
          ? { af3WeightFiles: this.af3WeightFiles }
          : {}),
        completed: records.map((record) => record.id),
      });
    } catch (error) {
      this.fail(
        error instanceof Error
          ? error.message
          : 'The GPU worker could not start.'
      );
    }
  }
}

export function predictionArchiveEntries(
  snapshot: PredictionSnapshot,
  runtime: unknown
) {
  if (!snapshot.config || !snapshot.records.length)
    throw new Error('There are no generated samples to download.');
  const entries: [string, string][] = [];
  for (const record of snapshot.records) {
    entries.push([`${record.engine}/${record.id}.pdb`, record.pdb]);
    entries.push([
      `${record.engine}/${record.id}.scores.json`,
      JSON.stringify(record.scores),
    ]);
  }
  if (snapshot.config.alignment)
    entries.push(['inputs/alignment.a3m', snapshot.config.alignment]);
  const planned = plannedJobs(snapshot.config);
  entries.push([
    'prediction-run.json',
    JSON.stringify(
      {
        schema_version: 2,
        state: snapshot.state,
        config: snapshot.config,
        settings: {
          recycles: 3,
          boltzSteps: 200,
          esmfold2Sampler: 'diffusion-15 (11 executed diffusion steps)',
          esmfold2TrunkPasses: 4,
          esmfold2LanguageModel: 'ESMC 600M int3, enabled',
          esmfold2ConfidenceHead: 'Synthyra/ESMFold2-600, separately trained',
          esmfold2TrunkReuse: false,
          msa: snapshot.config.alignment
            ? `${snapshot.config.alignmentSource ? 'ColabFold MMseqs2 search' : 'uploaded A3M'}; ESMFold2 does not use MSA`
            : 'single sequence',
          templates:
            'Only af3-templates uses the supplied template; all other modes disable templates',
          af3Steps: 200,
          af3Sampler: 'LocalFold exponential diffusion',
          ...(snapshot.config.engines.some((engine) =>
            engine.startsWith('af3-')
          )
            ? { officialAf3DataPipeline: false }
            : {}),
          precision: 'int5 folding weights; ESMC 600M int3 when using ESMFold2',
          colabfoldModels: snapshot.config.colabfoldModels,
          colabfoldSampling:
            'Total samples distributed over checkpoints; same seed ladder per checkpoint',
          af2RecycleSelection: 'highest multimerScore, later recycle on ties',
          af2Tolerance: 0,
        },
        runtime,
        completed: snapshot.records.map(
          ({
            id,
            engine,
            seed,
            checkpoint,
            provenance,
            elapsedMs,
            setupMs,
            startedAt,
            completedAt,
            gpu,
            memory,
            scores,
          }) => ({
            id,
            engine,
            seed,
            checkpoint,
            provenance,
            elapsedMs,
            setupMs,
            startedAt,
            completedAt,
            gpu,
            memory,
            meanPlddt: scores.meanPlddt,
            ptm: scores.ptm,
            iptm: scores.iptm,
          })
        ),
        missing: planned.filter(
          (job) => !snapshot.records.some((record) => record.id === job.id)
        ),
        error: snapshot.error,
        interpretation:
          'Experimental LocalFold browser ports. Prediction confidence is not evidence of an amyloid fold. MSA source and template use are recorded per sample. Native implementation parity has not been established. Analyze the generated structures separately.',
      },
      null,
      2
    ),
  ]);
  entries.push([
    'README.txt',
    'Experimental GPU Predictions\n\nPDB files contain predicted coordinates; B factors hold pLDDT. Scores include pLDDT, pTM, ipTM, and PAE when available. Seeds and exact settings are in prediction-run.json. A completed prediction is not a successful amyloid candidate.\n\nThese files do not include geometry, energetics, clustering, warnings, or candidate ranking. Use Analyze Generated Structures to calculate those and download the separate analysis ZIP.\n\nInference: LocalFold by Sergey Ovchinnikov, https://github.com/sokrypton/localfold (Beerware code). AF2 parameters: Google DeepMind, CC BY 4.0. Boltz 2: https://github.com/jwohlwend/boltz (MIT). ESMFold2 Experimental 600M: Biohub, https://github.com/Biohub/esm; confidence head: Synthyra/ESMFold2-600 (MIT). This is not the ESMC 6B ESMFold2 or ESMFold2-Fast model. ColabFold uses all five AF2 Multimer v3 checkpoints by default, via the LocalFold browser port, with an uploaded A3M or an alignment retrieved directly from ColabFold’s public MMseqs2 service after consent. Search settings and retained row counts are recorded in prediction-run.json; inputs/alignment.a3m contains the exact assembly alignment used. This does not run the Python ColabFold inference pipeline. AF3 uses a user imported checkpoint under Google DeepMind AlphaFold 3 Weights Terms of Use. Browser AF3 uses the same ColabFold MMseqs2 alignment or uploaded A3M; Sequence Only must be selected explicitly. It does not run the official AF3 Jackhmmer data pipeline or search for templates. AF3 With Templates uses only the supplied structure. AF3 modes differ only in template use. These browser ports are experimental, not validated as equivalent to native implementations.\n',
  ]);
  return entries;
}
