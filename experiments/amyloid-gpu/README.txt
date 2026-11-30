Amyloid GPU Feasibility Benchmark

This is an isolated experiment. Nothing in this directory is imported by the
website or included in its production analysis engine. It does not alter scores,
gate thresholds, MM-align, clustering, or ranking.

Run from the website repository root:

  node experiments/amyloid-gpu/run.mjs

Requirements: installed project dependencies, Node, Google Chrome with WebGPU,
and network access to the pinned Pyodide runtime on jsDelivr. All structures are
public fixtures already in the repository. No credentials or environment files
are read. The local HTTP server binds only to 127.0.0.1 and serves an allowlist.

Optional environment variables:
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: path to a real browser executable
  BENCHMARK_REPEATS: 1 through 10, default 3
  BENCHMARK_OUTPUT: JSON output path, default .local/amyloid-gpu-benchmark.json

Measurements:
  1. Run the unchanged pinned package in the same Pyodide runtime as the website.
     Time parsing, quality/repeats, geometry, packing, energetics, warnings, and
     report generation. Record the solvent surface subroutine and contact time
     separately. Nested timings must not be summed as independent stages.
  2. Capture exactly the surface routine's atom inputs, radii, 1,000 deterministic
     sphere points, spatial neighbor order, and local shielding predicates.
  3. Compare the original point counts with a float64 JavaScript CPU loop and a
     float32 WebGPU compute shader. GPU timings include buffer allocation,
     float32 conversion, uploads, dispatch, synchronization, readback, and copying
     results. Neighbor construction and Python/JS transfer are timed separately.
  4. Run a fresh complete descriptor pipeline using the JavaScript CPU loop.
     This includes neighbor construction, Python/JS transfers, scoring, and report
     generation. Compare the component JSON and CSV fingerprints, removing only
     the energy creation timestamp and normalizing its derived gate checksum.
     Manifest operational metadata is excluded. No numeric values are rounded
     in the component comparison. Point counts use integers by construction.
  5. Exercise isolated/coincident atoms, local shielding, near-cutoff geometry,
     large coordinate translations, and a missing-WebGPU CPU path. Synthetic
     cutoff probes test numerical behavior and are not biological fixtures.

The original and optimized CPU descriptor pipelines are measured end to end.
The GPU variant is a surface kernel benchmark, NOT an integrated GPU pipeline.
Any whole-pipeline GPU time is an explicitly labeled estimate:

  original descriptor time - original surface time
    + neighbor preparation/serialization/transfer + GPU surface round trip

This estimate does not measure the async GPU/Python integration or final return
of GPU areas into Python. Runtime/package startup, input download, UI rendering,
ZIP packaging, batch MM-align comparisons, HDBSCAN, and multiworker scheduling
are outside descriptor timings. GPU initialization/compilation is recorded once
separately. The first fixture provides an unmeasured warmup; fixture order and
CPU/GPU kernel order rotate. Each original pipeline run precedes its optimized
CPU run. Timing variation and initial JIT effects remain in the raw results.

Scientific caution:
  Equality on the tested structures is not a guarantee for all inputs. Float32
  thresholds can change individual sphere visibility decisions. The GPU shader
  has no precision correction and is not suitable for production scoring as is.
  A production implementation needs broader validation, precision handling,
  device-loss recovery, worker scheduling, and measurements on other hardware.
  The optimized CPU report retains the original algorithm metadata only for
  fingerprint comparison in this disposable experiment. Production artifacts
  must record the actual implementation if this code is ever integrated.

Provenance and attribution:
  Surface math and predicates are adapted from Amyloid_Candidates,
  amyloid_cross_check/energetics/surface.py, pinned commit
  1c85221ea38ffbaa1695eeb0a2962997abf94563. See LICENSE.txt and ATTRIBUTION.txt.
  The complete engine manifest, dependency pins, fixture hashes, code hashes,
  browser version, GPU adapter information, and raw trials are stored in JSON.

API references:
  https://www.w3.org/TR/WGSL/#floating-point-evaluation
  https://developer.mozilla.org/en-US/docs/Web/API/GPUBuffer/mapAsync
