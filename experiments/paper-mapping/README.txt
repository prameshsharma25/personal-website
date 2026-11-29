Local Paper Mapping Benchmark

Purpose
Compare WebLLM on WebGPU with Transformers.js on CPU/WASM for extracting
protein sites from publication passages. This is an isolated experiment; it is
not imported by the website and does not download models for site visitors.
No API keys or remote inference service are used.

Interactive Prototype
  npm run preview
Then open http://127.0.0.1:3904. Choose a runtime and model size, click
Load Local Model, and try a passage. The separate structure demonstration
uses actual 2OUG chain A coordinates and its author residue numbering.
No model downloads until Load Local Model is clicked.

Run
  cd experiments/paper-mapping
  npm ci
  npm test
  npm run test:browser
  npm run benchmark

Chrome must be installed. Override its location with
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH. The default path is macOS Chrome.
The runner serves an isolated harness at http://127.0.0.1:3904 and closes it
when done. Stop the interactive preview before running the benchmark. It uses a separate browser context for each runtime. First runs
download public model weights. Allow approximately 1 GB of download for both
0.5B variants, plus runtime files and browser memory. Memory estimates and
loading times are recorded. Page-level network records exclude worker requests and must not be interpreted as total
model download bandwidth.

Options
  BENCHMARK_MODEL_SIZE=0.5B   (or 1.5B)
  BENCHMARK_RUNTIMES=webllm-gpu,onnx-cpu
  BENCHMARK_REPEATS=2
  BENCHMARK_OUTPUT=.local/results
  BENCHMARK_CASES=mutation,range
  BENCHMARK_HEADED=true
An optional onnx-gpu path runs the identical ONNX q4 model on WebGPU to help
separate runtime/quantization effects from CPU-versus-GPU effects.

Design
Both paths use the same selected Qwen2.5-Instruct size with immutable model
repository revisions, the same messages, greedy generation, a 256-token
output budget, and a fresh chat per passage. Both final paths constrain
generation to the same JSON schema. Earlier unconstrained runs remain in
the report for comparison. Runtimes run separately in Web Workers. CPU uses
up to four
WASM threads where cross-origin isolation is available; its actual thread
count is recorded. Each runtime gets one unmeasured warmup generation.
Measured case order is reversed in every second round. Models are unloaded
between runtimes. A new worker measures a second load from browser cache.

WebLLM uses MLC q4f16_1, whereas ONNX uses q4. These are different runtime
implementations and numerical representations, so their speed difference is
an application comparison, not a pure hardware speedup. The optional ONNX
WebGPU measurement uses the same model file as ONNX CPU.

Measurements
  loadMs: imports, model transfer/cache access and runtime initialization.
  wallMs: complete generation including prompt processing and decoding.
  firstTextMs: first nonempty decoded text chunk, not necessarily first token.
  outputTokens: each runtime's own completion/stream token count.
  mainThreadMaxDelayMs: observed delay beyond a 100 ms main-thread timer.
  rssMiB: sum of RSS for the benchmark Chrome process tree, sampled every 2s.
This RSS sum can double-count shared memory and does not measure GPU memory.
It includes browser overhead. deviceMemoryGiB is the browser's coarse report,
not a measurement of model use. No universal device-speed claim is warranted.

Accuracy
cases.json has twelve predeclared diagnostic cases: eight authored controls
and four attributed, verbatim excerpts from two open-access publications.
Raw outputs are retained. JSON validity, schema validity, usable site syntax,
exact mention-set matches, precision/recall and verbatim evidence support are scored separately. A
quoted passage is evidence that a site was mentioned, not proof of its
biological role. Negated experimental effects still mention a residue.
This small set is not a representative scientific validation corpus.

Mapping prototype
mapping.mjs includes a conservative explicit-site resolver. It accepts only
prevalidated reference-to-coordinate maps supplied by a caller, checks the
protein label and residue identity, reports absent coordinates, rejects
ambiguous chain mappings and requires explicit evidence for residue numbers.
It does not independently resolve organisms, homologues, numbering schemes,
insertion codes, domain boundaries or functional interpretations. A model's
output is never sufficient by itself to assert those mappings are correct.

Data attribution
Dr. Devlina Chakravarty and colleagues, including Dr. Lauren Porter (2023):
https://doi.org/10.1038/s41467-023-38519-0
Myeongsang Lee and colleagues, including Dr. Devlina Chakravarty and
Dr. Lauren Porter (2025): https://doi.org/10.1038/s41467-025-60759-5
Short excerpts were taken from Europe PMC XML, flattening inline markup.
Both source articles are available under CC BY 4.0:
https://creativecommons.org/licenses/by/4.0/

Runtime references
https://webllm.mlc.ai/docs/
https://huggingface.co/docs/transformers.js/index
https://www.npmjs.com/package/@huggingface/transformers-structured-output
https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC
https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct

Current scope
This experiment reads short passages, not whole papers. It proposes residue
sites and quotes. It does not infer allosteric networks, prove functional
claims, or identify a unique species/isoform. The production reader is
unchanged. See BENCHMARK_REPORT.txt for the measured limitations.

Browser UI checks stub model responses so they are fast and reproducible.
The separate benchmark runs the real downloaded models on the real browser
runtimes. These are complementary checks, not interchangeable accuracy tests.

Review saved measurements with:
  node report.mjs results/final-0.5b.json results/final-1.5b.json
