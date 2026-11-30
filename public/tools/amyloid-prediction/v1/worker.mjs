import {
  hardwareAdapter,
  validateConfig,
  plannedJobs,
  validatePdb,
  SETTINGS,
  ENGINE_NAMES,
  needsAf3Weights,
  validateWeightFiles,
} from './protocol.mjs';
import { loadLocalAf3Weights, sha256 } from './local-af3.mjs';

let running = false;
self.onmessage = async ({ data }) => {
  if (running) return;
  running = true;
  const post = (type, fields = {}) =>
    self.postMessage({ type, requestId: data.requestId, ...fields });
  let device, localAf3;
  try {
    const adapter = await hardwareAdapter();
    const info = adapter.info ?? {};
    const gpu = {
      vendor: info.vendor || 'Hardware GPU',
      architecture: info.architecture || '',
      description: info.description || '',
      isFallbackAdapter: false,
    };
    if (data.type === 'probe') {
      device = await adapter.requestDevice();
      post('ready', { gpu });
      return;
    }
    if (data.type !== 'run') throw new Error('Unknown prediction request.');
    const config = validateConfig(data.config);
    if (!config.engines.includes(data.engine))
      throw new Error('Engine does not match this run.');
    const jobs = plannedJobs(config).filter(
      (job) => job.engine === data.engine
    );
    const done = new Set(data.completed ?? []);
    if (
      [...done].some((id) => !plannedJobs(config).some((job) => job.id === id))
    )
      throw new Error('Unknown completed sample.');
    const isAf3 = needsAf3Weights([data.engine]);
    if (isAf3) validateWeightFiles(data.af3WeightFiles);
    post('status', { message: 'Preparing GPU', fraction: 0 });
    const runtime = await import('./localfold.mjs');
    device = await runtime.requestAlphaFoldDevice(adapter, {
      memoryBudgetBytes: null,
    });
    let lost = false;
    device.lost.then((info) => {
      if (info.reason === 'destroyed') return;
      lost = true;
      post('error', {
        message: `GPU connection lost: ${info.message || info.reason}. Completed samples are retained. Retry on a supported GPU.`,
      });
    });
    let gpuError = '';
    device.addEventListener('uncapturederror', (event) => {
      gpuError = event.error.message;
    });
    void runtime.settleGridAttendTiling(device);
    post('gpu', { gpu });
    const loadStarted = performance.now();
    let last = 0;
    let currentFraction = 0;
    const progress = (message, fraction) => {
      if (lost) throw new Error('GPU connection lost.');
      if (gpuError) throw new Error(`GPU execution failed: ${gpuError}`);
      if (Number.isFinite(fraction))
        currentFraction = Math.max(
          currentFraction,
          Math.max(0, Math.min(1, fraction))
        );
      if (performance.now() - last < 150 && currentFraction < 1) return;
      last = performance.now();
      post('status', { message, fraction: currentFraction });
    };
    const weightsProgress = ({ loadedBytes, totalBytes }) =>
      progress(
        `Loading Model · ${Math.round(loadedBytes / 1048576)} / ${Math.round(totalBytes / 1048576)} MiB`
      );
    const esm =
      data.engine === 'esmfold2' ? await import('./esmfold2.mjs') : null;
    const usesTemplates = data.engine === 'af3-templates';
    let templateCoverage = [];
    if (usesTemplates) {
      // Reject an unreadable or unmappable template before decoding any weights.
      const built = runtime.buildTemplate({
        text: config.template.text,
        chain: config.template.chainId,
        query: config.sequence,
        tokens: config.sequence.length * config.copies,
      });
      if (!built || !built.coverage?.residues)
        throw new Error(
          'The supplied template does not cover the requested sequence.'
        );
    }
    let model;
    if (isAf3) {
      localAf3 = await loadLocalAf3Weights(
        runtime,
        data.af3WeightFiles,
        weightsProgress
      );
      model = localAf3.weights;
    } else if (esm) {
      model = await esm.loadEsmfold2Weights(weightsProgress, {
        languageModel: true,
        family: 'ef2-fast-600m',
      });
    } else if (data.engine === 'boltz2') {
      model = await runtime.loadAf3Weights(weightsProgress, 'boltz2');
    }
    let loadedCheckpoint = null;
    let setupMs = performance.now() - loadStarted;
    const inputProvenance = {
      msa: {
        mode: config.alignment
          ? config.alignmentSource
            ? 'ColabFold MMseqs2 search'
            : 'uploaded A3M'
          : 'single sequence',
        ...(config.alignmentSource ? { source: config.alignmentSource } : {}),
        sha256: config.alignment ? await sha256(config.alignment) : null,
      },
      template: usesTemplates
        ? {
            name: config.template.name,
            chainId: config.template.chainId,
            sha256: await sha256(config.template.text),
            assignment:
              'same chain template mapped independently to every homomer copy',
          }
        : null,
    };
    const chains = Array(config.copies).fill(config.sequence);
    for (const job of jobs) {
      if (done.has(job.id)) continue;
      currentFraction = 0;
      post('sample-start', { job });
      if (data.engine === 'colabfold' && loadedCheckpoint !== job.checkpoint) {
        const loading = performance.now();
        if (loadedCheckpoint)
          runtime.releaseModel(
            loadedCheckpoint === 1 ? 'multimer' : `multimer-${loadedCheckpoint}`
          );
        model = undefined;
        model = await runtime.loadModel(
          'msa',
          weightsProgress,
          undefined,
          job.checkpoint === 1 ? 'multimer' : `multimer-${job.checkpoint}`
        );
        loadedCheckpoint = job.checkpoint;
        setupMs = performance.now() - loading;
      }
      const startedAt = new Date().toISOString();
      const start = performance.now();
      let pdb,
        confidence,
        selectedRecycle = null;
      if (data.engine === 'colabfold') {
        const prediction = await new runtime.AlphaFoldUnifiedGpu(
          device
        ).predictA3m(
          config.alignment || runtime.singleSequenceA3m(chains, 'multimer'),
          model.weights,
          model.featureTables,
          {
            recycles: SETTINGS.recycles,
            randomSeed: job.seed,
            maxMsaSequences: 508,
            maxExtraSequences: 1024,
            chainLengths: chains.map((chain) => chain.length),
            tolerance: 0,
            outerProductMeanFirst: true,
            positionScale: 20,
            chainAware: true,
            chainSequences: chains,
          },
          model.paeBreaks,
          undefined,
          (p) =>
            progress(
              `Folding With ColabFold · Checkpoint ${job.checkpoint}`,
              p.completed / p.total
            )
        );
        const rank = (r) =>
          r.confidence.multimerScore ?? r.confidence.iptm ?? -Infinity;
        selectedRecycle = prediction.recycles.length - 1;
        for (let i = selectedRecycle; i >= 0; i--)
          if (
            rank(prediction.recycles[i]) >
            rank(prediction.recycles[selectedRecycle])
          )
            selectedRecycle = i;
        const best = prediction.recycles[selectedRecycle];
        confidence = best.confidence;
        pdb = runtime.predictionToPdb(
          chains.join(''),
          best.structure,
          confidence.plddt,
          chains.map((c) => c.length)
        );
      } else if (esm) {
        const prediction = await esm.foldEsmfold2(device, {
          sequence: chains.join(':'),
          shape: { ...model.shape, loops: SETTINGS.esmfold2TrunkPasses },
          weights: model.weights,
          confidenceWeights: model.confidenceWeights,
          tower: esm.languageModelRunner(
            device,
            new esm.GpuBufferAllocator(device),
            model,
            model.shape.pairChannels
          ),
          sampler: SETTINGS.esmfold2Sampler,
          seed: job.seed,
          languageModel: true,
          languageModelMiB: model.language.megabytes,
          onStatus: (message) => progress(message),
          onProgress: (fraction) =>
            progress('Folding With ESMFold2 Experimental 600M', fraction),
        });
        const plddt = Float32Array.from(
          prediction.confidence.plddt,
          (value) => value * 100
        );
        confidence = {
          plddt,
          meanPlddt:
            plddt.reduce((sum, value) => sum + value, 0) / plddt.length,
          predictedAlignedError: prediction.confidence.pae,
          ptm: prediction.confidence.ptm,
          iptm: prediction.confidence.iptm,
        };
        pdb =
          'REMARK   1 ESMFOLD2 EXPERIMENTAL 600M; LOCALFOLD; NO MSA OR TEMPLATES.\n' +
          'REMARK   1 B FACTORS: PLDDT FROM SYNTHYRA CONFIDENCE HEAD (0-100).\n' +
          esm.toPdb(
            prediction.features.batch,
            esm.toDensePositions(prediction.features, prediction.coordinates),
            esm.spreadOverAtoms(prediction.features, plddt, 1)
          );
      } else {
        const prediction = await runtime.foldAf3({
          sequence: chains.join(':'),
          calls: isAf3 ? SETTINGS.af3Steps : SETTINGS.boltzSteps,
          alignment: config.alignment || null,
          templates: usesTemplates
            ? chains.map((_, chain) => ({
                text: config.template.text,
                chainId: config.template.chainId,
                chain,
              }))
            : [],
          recycles: SETTINGS.recycles,
          seed: job.seed,
          device,
          weights: model,
          maxMsaSequences: 512,
          onStatus: (message) => progress(message),
          onProgress: (fraction) =>
            progress(`Folding With ${ENGINE_NAMES[data.engine]}`, fraction),
          remark: [
            `${ENGINE_NAMES[data.engine].toUpperCase()}; LOCALFOLD WEBGPU; ${config.alignment ? (config.alignmentSource ? 'COLABFOLD MMSEQS2 MSA' : 'UPLOADED MSA') : 'SINGLE SEQUENCE'}; ${usesTemplates ? 'USER TEMPLATE' : 'NO TEMPLATES'}.`,
          ],
        });
        templateCoverage = prediction.templateCoverage ?? [];
        if (
          usesTemplates &&
          (templateCoverage.length !== config.copies ||
            templateCoverage.some((coverage) => !coverage.residues))
        )
          throw new Error(
            'AF3 did not apply the supplied template to every chain. No prediction was accepted.'
          );
        pdb = prediction.pdb;
        confidence = prediction.confidence;
      }
      await device.queue.onSubmittedWorkDone();
      if (lost || gpuError) throw new Error(gpuError || 'GPU connection lost.');
      validatePdb(pdb, config);
      if (!Number.isFinite(confidence?.meanPlddt))
        throw new Error('The model returned invalid confidence scores.');
      const finite = (value) => (Number.isFinite(value) ? value : null);
      const scores = {
        meanPlddt: confidence.meanPlddt,
        ptm: finite(confidence.ptm),
        iptm: finite(confidence.iptm),
        multimerScore: finite(confidence.multimerScore),
        plddt: Array.from(confidence.plddt),
        predictedAlignedError: Array.from(
          confidence.predictedAlignedError ?? []
        ),
        selectedRecycle,
      };
      const record = {
        ...job,
        pdb,
        scores,
        provenance: {
          ...inputProvenance,
          ...(isAf3 ? { officialAf3DataPipeline: false } : {}),
          // ESMFold2 never consumes the MSA.
          ...(esm
            ? { msa: { mode: 'not used by ESMFold2', sha256: null } }
            : {}),
          checkpoint: job.checkpoint
            ? `model_${job.checkpoint}_multimer_v3`
            : isAf3
              ? 'alphafold3'
              : data.engine,
          weights: localAf3?.provenance ?? {
            source: 'pinned public bundle; see runtime.json',
          },
          templateMode: usesTemplates ? 'with templates' : 'without templates',
          templateCoverage,
          recycles: esm ? null : SETTINGS.recycles,
          diffusionSteps: isAf3
            ? SETTINGS.af3Steps
            : data.engine === 'boltz2'
              ? SETTINGS.boltzSteps
              : null,
        },
        elapsedMs: performance.now() - start,
        setupMs,
        startedAt,
        completedAt: new Date().toISOString(),
        gpu,
        memory: runtime.memoryTotals(device),
      };
      post('sample', { record });
      done.add(job.id);
    }
    post('complete');
  } catch (error) {
    post('error', {
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    // Each engine owns a worker and a device. The controller terminates the
    // worker before changing engines, releasing decoded weights and GPU buffers.
    localAf3?.dispose();
    device?.destroy();
    running = false;
  }
};
