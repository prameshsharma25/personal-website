// Rebuild only when deliberately updating the pinned LocalFold revision.
// Usage: node scripts/build-prediction-runtime.mjs /path/to/localfold
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const revision = 'f98fc0083d0fe9dc475180a176509d5e16b811f7';
if (!process.argv[2])
  throw new Error('Provide the pinned LocalFold source directory.');
const root = resolve(process.argv[2]);
const git = process.env.GIT_EXECUTABLE || 'git';
if (
  execFileSync(
    git,
    ['-C', root, 'status', '--porcelain', '--untracked-files=no'],
    { encoding: 'utf8' }
  ).trim()
)
  throw new Error(
    'Use an unmodified LocalFold checkout to preserve the recorded provenance.'
  );
if (
  execFileSync(git, ['-C', root, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim() !== revision
)
  throw new Error('LocalFold revision does not match the reviewed version.');
const destination = resolve('public/tools/amyloid-prediction/v1');
await mkdir(destination, { recursive: true });
await build({
  stdin: {
    contents: `
    export { requestAlphaFoldDevice } from './webgpu/runtime/device.js';
    export { settleGridAttendTiling } from './webgpu/af3/trunk/grid-attend-race.js';
    export { loadModel, releaseModel } from './web/model.js';
    export { AlphaFoldUnifiedGpu } from './webgpu/af2/multimer/model.js';
    export { singleSequenceA3m } from './shared/input/mmseqs2-api.js';
    export { predictionToPdb } from './web/prediction-results.js';
    export { loadAf3Weights, foldAf3 } from './web/af3-model.js';
    import { HttpTensorStore } from './shared/bundles/http-tensor-store.js';
    import { tensorByteLength } from './shared/weights/dtype.js';
    import { loadManifest } from './shared/bundles/manifests/index.js';
    import { trunkWeights, confidenceWeights } from './shared/af3/weights/weights.js';
    import { diffusionWeights, atomReference, targetFeatureWeights } from './shared/af3/weights/diffusion-weights.js';
    export { buildTemplate } from './web/template-source.js';
    export const localAf3 = { HttpTensorStore, tensorByteLength, trunkWeights, confidenceWeights,
      diffusionWeights, atomReference, targetFeatureWeights, expectedManifest: () => loadManifest('af3') };
    export { memoryTotals } from './webgpu/runtime/device-memory.js';
  `,
    resolveDir: root,
    sourcefile: 'prediction-entry.js',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  // fittedPdb optionally reads window.py2Dmol; workers have no viewer or window.
  // With no viewer it preserves the predicted coordinates. No kernel changes.
  define: { window: 'globalThis' },
  outfile: resolve(destination, 'localfold.mjs'),
  banner: {
    js: '/* LocalFold by Sergey Ovchinnikov. Beerware license: LOCALFOLD-LICENSE.txt. Pinned source in runtime.json. */',
  },
});
// The experimental ESMFold2 port is lazy loaded independently of AF2/Boltz.
await build({
  stdin: {
    contents: `
      export { loadEsmfold2Weights, languageModelRunner } from './web/esmfold2-model.js';
      export { foldEsmfold2 } from './webgpu/esmfold2/fold.js';
      export { GpuBufferAllocator } from './webgpu/runtime/allocator.js';
      export { spreadOverAtoms, toDensePositions } from './shared/esmfold2/featurise.js';
      export { toPdb } from './webgpu/af3/fold.js';
    `,
    resolveDir: root,
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  define: { window: 'globalThis' },
  outfile: resolve(destination, 'esmfold2.mjs'),
  banner: {
    js: '/* LocalFold experimental ESMFold2 port. See LOCALFOLD-LICENSE.txt and runtime.json. */',
  },
});
await copyFile(
  resolve(root, 'LICENSE'),
  resolve(destination, 'LOCALFOLD-LICENSE.txt')
);
await build({
  stdin: {
    contents: "export {writeZip} from './web/zip.js';",
    resolveDir: root,
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  outfile: resolve(destination, 'zip.mjs'),
  banner: {
    js: '/* LocalFold ZIP writer by Sergey Ovchinnikov. See LOCALFOLD-LICENSE.txt. */',
  },
});
await writeFile(
  resolve(destination, 'runtime.json'),
  JSON.stringify(
    {
      source: 'https://github.com/sokrypton/localfold',
      revision,
      sha256: createHash('sha256')
        .update(await readFile(resolve(destination, 'localfold.mjs')))
        .digest('hex'),
      esbuild: '0.28.2',
      modifications: [
        'Bundle for a module worker; window is bound to globalThis. No inference kernel changes.',
      ],
      engines: {
        colabfold: {
          workflow:
            'ColabFold style AF2 Multimer ensemble, LocalFold browser port',
          models: [1, 2, 3, 4, 5].map((i) => `model_${i}_multimer_v3`),
          deltaWeightsRevision: 'e960ea140c77eac0bfa325d04b87ef9d1617dc4e',
          weightsRevision: 'b61b5a3ed56470025daeac7986f884bb5451d2fd',
          license: 'CC BY 4.0',
        },
        esmfold2: {
          model: 'ESMFold2-Experimental-Fast-base600M-step1500k',
          upstream:
            'https://huggingface.co/biohub/ESMFold2-Experimental-Fast-base600M-step1500k',
          family: 'ef2-fast-600m',
          weightsRevision: '7f265c212f303a9ad57aff2e122cb8bf607eefab',
          languageModel: 'ESMC 600M',
          languageWeightsRevision: '71ece3571b80e6cdb06f3b95f785187171c718da',
          confidenceHead:
            'Synthyra/ESMFold2-600 (trained separately on the frozen trunk)',
          precision: 'int5 trunk; int3 ESMC',
          license: 'MIT; see upstream notices',
          runtimeSha256: createHash('sha256')
            .update(await readFile(resolve(destination, 'esmfold2.mjs')))
            .digest('hex'),
          benchmarkParity:
            'Not established. This is the experimental 600M model, not ESMFold2 or ESMFold2-Fast with ESMC 6B.',
        },
        af3: {
          model: 'alphafold3',
          weights: 'User imported local bundle; file hashes recorded per run',
          modes: ['af3-no-templates', 'af3-templates'],
          sampler: 'LocalFold exponential diffusion, 200 steps, 3 recycles',
          license: 'Google DeepMind AlphaFold 3 Weights Terms of Use',
          benchmarkParity:
            'Not established; native AF3 parity requires validation.',
        },
        boltz2: {
          model: 'boltz2',
          weightsRevision: '651a25ba8a57c6d18caacf50ab7180b255eb5a82',
          license: 'MIT',
        },
      },
      precision: 'LocalFold int5 folding weights; int3 ESMC for ESMFold2',
    },
    null,
    2
  ) + '\n'
);
