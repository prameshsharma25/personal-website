# Local GPU Prediction Runner

This optional runner connects Amyloid Structure Analysis to installed upstream implementations:

* ColabFold 1.6.3, with all five AF2 Multimer v3 models, MSA search or uploaded A3M, and searched or uploaded templates.
* Official Google DeepMind AlphaFold 3, with independent native MSA generation and separate With Templates and Without Templates modes.
* Biohub ESMFold2 with its bundled ESMC 6B language model and native confidence head. Single sequence and uploaded A3M are supported. Templates are not an ESMFold2 input.

The website's existing experimental browser ports are separate options. This runner requires Linux and a working NVIDIA CUDA GPU. It does not enable CPU inference or run on Vercel. Apple WebGPU support does not imply CUDA support. GPU detection verifies an operation, but does not guarantee enough memory for a particular input.

The full model adapters have automated protocol, adapter, recovery, export, and browser integration tests. Real inference on these native CUDA engines has not yet been validated on the development Mac. Treat this integration as experimental until the GPU smoke runs below pass. Benchmark parity remains unverified because the benchmark's original checkpoint and generation settings are not available.

## Install

Run these commands from this repository on the computer with the CUDA GPU. A compatible NVIDIA driver, Python 3.12, and Git must already be installed. Allow substantial disk space and system memory for upstream dependencies and the full model weights. These are not the small browser checkpoints.

```sh
python3.12 -m venv .local/colabfold
.local/colabfold/bin/python -m pip install --upgrade pip
.local/colabfold/bin/python -m pip install -r services/prediction/requirements-colabfold.txt

python3.12 -m venv .local/esmfold2
.local/esmfold2/bin/python -m pip install --upgrade pip
.local/esmfold2/bin/python -m pip install -r services/prediction/requirements-esm.txt
```

Keep the environments separate. If your PyTorch installation has no CUDA support, use the CUDA installation command from [PyTorch](https://pytorch.org/get-started/locally/) inside the ESMFold2 environment. The runner refuses CPU-only installations. ColabFold's pinned extra includes its native tool binaries. See [ColabFold](https://github.com/sokrypton/ColabFold) and [Biohub ESM](https://github.com/Biohub/esm) for platform requirements and licenses.

Check each environment without downloading weights or running prediction:

```sh
.local/colabfold/bin/python services/prediction/engine.py --probe colabfold
.local/esmfold2/bin/python services/prediction/engine.py --probe esmfold2_full
```

Start the bridge with the system Python. The bridge itself uses only the standard library:

```sh
python3 services/prediction/server.py \
  --colabfold-python .local/colabfold/bin/python \
  --esm-python .local/esmfold2/bin/python
```

You can configure just one engine. The other stays unavailable. The bridge listens only at `127.0.0.1:8766`. Copy the generated connection token into **Connect A Local CUDA GPU For Full Models** in the website. The token remains in page memory and is sent only to the loopback runner. Refreshing the page requires reconnecting. Keep this terminal running. Closing it stops the service; saved samples remain on disk.

Production origins `https://prameshsharma.com` and `https://www.prameshsharma.com`, plus local port 3000, are allowed. For a development port or a Vercel preview, explicitly add its exact origin:

```sh
python3 services/prediction/server.py \
  --colabfold-python .local/colabfold/bin/python \
  --esm-python .local/esmfold2/bin/python \
  --origin http://127.0.0.1:3817
```

Your browser may ask for local network access. Allow that connection if you started the runner yourself. Browser and enterprise policies can block HTTPS-to-loopback connections; use a local website preview in that case. Do not disable browser security or expose the runner to the internet. No credentials or environment variables are needed on Vercel.

## Generate And Recover

Select **Generate Structures**, then **Full Models On Local GPU**. ColabFold defaults to its MMseqs2 search and five models across five seeds, giving 25 samples. AF3 defaults to five diffusion samples across five seeds, also giving 25 samples, with ten recycles. ESMFold2 defaults to 25 seeds, one diffusion sample per seed, 20 trunk passes, and 200 sampling steps. Multiple seeds do not guarantee distinct conformations.

All accept one standard amino acid sequence repeated in 2 to 8 identical chains, up to 2,000 total residues. These are application limits, not tested GPU capacity claims. The included example is `LVFFAEDVGSNKGAIIGLMVGGVVIA` in five chains, taken from the existing 2BEG prediction fixture. It supplies a sequence, not template coordinates.

Public ColabFold MSA or template search requires an explicit checkbox because it sends the sequence to the upstream search service. Searches run serially. Uploaded A3M files must contain the query as their first row and span one unique chain; the runner adds the homomer multiplicity. Use no templates or upload up to four PDB template files. Uploaded alignments and templates are sent only to the runner on this computer. Model and CCD downloads still require internet access.

One run is active at a time, avoiding competing model allocations. Pause terminates inference and preserves validated samples already written to disk. An unfinished sample runs again. Resume skips completed model/seed pairs. Restarting the bridge converts any interrupted active run to Paused. If a forced shutdown leaves an engine running, a filesystem lock blocks new inference until that process exits. Reconnect and choose the run under **Saved Prediction Runs**. The default location is `~/.local/amyloid-predictions`; `--data-dir` changes it. Runs are not automatically deleted.

Download a ZIP after completion or pause. It includes the input configuration, completed structures, confidence scores, upstream artifacts, recorded software versions, weight identifiers, integrity hashes, and missing-versus-completed sample counts. Full ESMFold2 and AF3 retain both original mmCIF and converted PDB coordinates. ColabFold records SHA-256 hashes of the actual AF2 parameter files. Native logs remain in the local run folder; they are not included in the download.

**Analyze Local Predictions** transfers the PDB files into the existing on-device analysis inputs. Then select **Analyze On My Device** to calculate descriptors, warnings, clustering, and candidate ranking. Prediction outputs and post-prediction reports are separate exports.

## Pinned Settings

ColabFold source: `84c27d9cc500489fd9b97545d2325b9d00f251d5`, version 1.6.3. AF2 model type: `alphafold2_multimer_v3`. Default three recycles, zero recycle early-stop tolerance, native multimer ranking, no Amber relaxation. Uploaded alignments use the non-single-sequence MSA setting so upstream does not discard homologs. The fetched MSA is reused for later seeds and resumes when available. AF2 weights are downloaded by upstream and hashed in each run.

ESM source: `d49ee4606ea4a95a8bc7388171a6e21fefdf1c26`. Checkpoint: `biohub/ESMFold2` at `69869f737beffec5294845ede23db5fc0b4f509e`, including the bundled ESMC 6B and pinned CCD. Native FP8 language model storage with upstream GPU upcasting where needed; reference kernel backend; `lm_dropout=0.3`. No browser quantization or replacement confidence head.

The original benchmark recipe can be compared later. Do not interpret these defaults as reproducing the benchmark's successful candidate rates. AF3 in this native runner uses its official pipeline as described below. Separately, the website offers experimental browser AF3 with ColabFold MMseqs2 MSAs and user supplied templates. The browser fallback does not change this native runner’s official MSA or template search.

## Verification

```sh
python3 -m unittest discover -s services/prediction -p 'test_*.py' -v
npm run typecheck
node --import tsx --test tests/native-prediction.test.ts tests/amyloid-prediction.test.ts
npx playwright test tests/browser/native-prediction.spec.ts tests/browser/amyloid-prediction.spec.ts
```

The automated browser and subprocess tests use simulated engines. On an actual CUDA system, first request one model and one seed from ColabFold, then one ESMFold2 seed. Verify both complete, download each ZIP, and pass its PDB through the existing descriptor calculation before increasing the batch. A full 25-sample run should be benchmarked there, including peak GPU memory and wall time. No native performance estimate is implied by the protocol tests.

## Official AF3 Installation And MSA Generation

AF3 runs the official `run_alphafold.py`, pinned to `ca7b2a3ba5584df8b334b824acb8d3b2c326e652`. Install that checkout using the [upstream installation instructions](https://github.com/google-deepmind/alphafold3/blob/ca7b2a3ba5584df8b334b824acb8d3b2c326e652/docs/installation.md). This adapter uses upstream GPU defaults and requires Linux with an NVIDIA GPU of compute capability 8.0 or newer. The full databases need up to 1 TB of disk space; upstream recommends at least 64 GB of system RAM. GPU detection does not establish sufficient memory for a batch.

Use a separate Python environment with upstream JAX/CUDA dependencies, built AF3 extensions, chemical component data, and HMMER tools on its PATH. Install the source as editable so the configured interpreter and checkout are verifiably the same implementation. In that environment:

```sh
python -m pip install -e /path/to/alphafold3
python -m pip install -r services/prediction/requirements-af3.txt
```

The requirements file adds only the mmCIF conversion dependency. It does not install AF3, fetch its parameters, or download the databases. Obtain authorized native AF3 weights directly through the upstream process. The browser's converted int5 weights cannot be used here.

Start the bridge with the native paths, optionally alongside the other engines:

```sh
python3 services/prediction/server.py \
  --af3-python /path/to/af3-env/bin/python \
  --af3-source-dir /path/to/alphafold3 \
  --af3-model-dir /path/to/af3-parameters \
  --af3-db-dir /path/to/af3-databases \
  --colabfold-python .local/colabfold/bin/python
```

The health check validates the pinned checkout, installed package, tools, standard unsharded database files, native parameter files, Gemmi, and a CUDA operation before enabling either AF3 mode. Both AF3 options share the same installation. Unsupported or missing installations stay disabled. Do not put weights or databases in public website assets or Git.

The AF3 workflow is separate from ColabFold:

1. Write official AF3 JSON with both `unpairedMsa` and `pairedMsa` omitted. This requests native MSA generation. Empty strings would instead disable that search.
2. Run `--run_data_pipeline=true --run_inference=false`. The upstream pipeline searches UniRef90, MGnify, small BFD, and UniProt with Jackhmmer, combines/deduplicates the unpaired alignments, and preserves UniProt headers for AF3's own pairing logic. The search runs on the local CPU.
3. With Templates omits the template field so AF3 performs its native PDB template search. Without Templates supplies `templates: []`, skipping template search while still generating both MSAs. With Templates can legitimately find no matching templates; its prepared JSON records the actual hits.
4. Save and validate `af3-data.json` with its integrity checkpoint. Later seeds and resumed runs reuse these exact alignments and template hits. Interrupted preparation restarts that stage; completed prediction samples remain on disk.
5. Run `--run_data_pipeline=false --run_inference=true` on the CUDA GPU for each seed. Only `modelSeeds` changes in the prepared JSON. Native pairing headers are never passed through the ColabFold A3M sanitizer.

The ZIP includes the prepared JSON with paired/unpaired MSA strings, native template data, original mmCIF, converted PDB, full confidence outputs, per-seed upstream ranking CSVs, terms, and provenance. Native AF3 weights are hashed but never copied into the run or archive. Database file sizes/timestamps and the source revision are recorded; these are not full database content hashes. The analysis handoff uses PDB coordinates, while the original AF3 output remains available in the ZIP.

ColabFold continues to call its own `colabfold_batch` workflow, with `mmseqs2_uniref_env`, upstream homomer handling, pairing mode, and ColabFold template handling. Its search needs explicit consent to send the sequence to the public MMseqs2 service. The AF3 path accepts no ColabFold MSA, and failures never silently switch between engines or to sequence-only inference.

The adapter and browser contracts are tested with simulated upstream output. Before considering native AF3 validated, run one seed with one diffusion sample in each template mode on a configured CUDA machine, inspect the saved MSAs and template lists, then verify resume, ZIP contents, and analysis handoff. Native numerical parity and the benchmark recipe remain unverified.
