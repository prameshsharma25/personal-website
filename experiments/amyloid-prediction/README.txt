Browser Prediction Feasibility
November 29, 2026, America/New_York

This is an isolated experiment. The website does not import these scripts.
It exercises an unmodified, pinned LocalFold checkout through its browser UI.
Model execution uses the GPU reached by stock Chrome. It does not call a
prediction service, use credentials, or install native prediction engines.

Prerequisites

Run from the personal-website repository with its existing Playwright dependency
and Chrome installed. Node and Python 3 are required. The test downloads public
model weights (hundreds of MB) and uses a dedicated temporary browser profile.
Run only one predictor benchmark at a time; all use loopback port 8719.
The upstream project has its own code and model license/attribution terms.

Reproduce

export BENCHMARK_OUTPUT="$PWD/.local/amyloid-prediction"
export LOCALFOLD_ROOT="$BENCHMARK_OUTPUT/localfold"
git clone https://github.com/sokrypton/localfold "$LOCALFOLD_ROOT"
git -C "$LOCALFOLD_ROOT" checkout f98fc0083d0fe9dc475180a176509d5e16b811f7
node experiments/amyloid-prediction/run.mjs monomer
node experiments/amyloid-prediction/run.mjs multimer
node experiments/amyloid-prediction/run.mjs boltz2
node experiments/amyloid-prediction/run.mjs nogpu
node experiments/amyloid-prediction/analyze.mjs
python3 experiments/amyloid-prediction/validate.py

If necessary set GIT_EXECUTABLE to a working git binary and
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to Chrome's path. On the machine tested,
the working git binary was /Library/Developer/CommandLineTools/usr/bin/git.
Use a new BENCHMARK_OUTPUT directory to measure a fresh browser profile.
Reports include the model's own setup/inference timing and external wall time.
Subsequent cases in one engine session reuse model weights and compiled kernels.
This is a feasibility sample, not a statistically stable performance benchmark.

Inputs And Settings

AF2 model_1_ptm: the upstream 59 residue acceptance sequence, one chain.
AF2 model_1_multimer_v3 and Boltz 2: full Aβ42, 42 residues per chain:
DAEFRHDSGYEVHHQKLVFFAEDVGSNKGAIIGLMVGGVVIA
Three copies with seeds 0 and 1; five copies with seed 2.
No MSA search or templates; three recycles. Boltz: 200 diffusion steps.
The tested LocalFold weight bundles use int5 quantization.
Changing seeds produces distinct geometry in these tests.

Outputs

results/<engine>/report.json: settings, status, wall time, GPU accounting.
results/<engine>/*.pdb and *.zip: prediction coordinates and confidence data.
results/pipeline-compatibility.json: unchanged website descriptor and gate reports.
results/validation.json: exact chain/sequence checks, finite coordinates,
backbone atoms, archive integrity, and identity of files passed to analysis.
results/nogpu/report.json: simulated absence of WebGPU and WebGL capability.

The analysis compatibility check covers per-structure geometry, packing,
energetics and warning reports. It does not rerun pairwise clustering/ranking.
No GPU speedup factor can be inferred: no matched native CPU baseline was run.
No 125-prediction queue, native CUDA parity, MSA/template quality study, other
GPU vendor, mobile device, or GPU-loss recovery benchmark was run.

There is no tested CPU prediction fallback. The inspected upstream UI can try
WebGL2 on supported GPUs when WebGPU is unavailable, but rejects software
renderers. The no-GPU probe checks its rejection path. Existing uploaded-PDB
analysis remains separate and already works on CPU.

Provenance

LocalFold: https://github.com/sokrypton/localfold
Pinned commit: f98fc0083d0fe9dc475180a176509d5e16b811f7
AF2 monomer weights: sokrypton/localfold HF revision
8a8aa55554b71e8e867a197e84f382cad3f444ad, af2-monomer-int5
AF2 multimer weights: sokrypton/localfold HF revision
b61b5a3ed56470025daeac7986f884bb5451d2fd, af2-multimer-int5
Boltz 2 weights: sokrypton/localfold HF revision
651a25ba8a57c6d18caacf50ab7180b255eb5a82, boltz2-int5

The native Amyloid_Benchmark engines and these quantized browser ports have
not been demonstrated to produce equivalent candidate pools. Do not report
these predictions as reproducing that benchmark's success rates.
