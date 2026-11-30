# Local GPU Prediction Runner

This optional runner connects Amyloid Structure Analysis to two installed upstream implementations:

* ColabFold 1.6.3, with all five AF2 Multimer v3 models, MSA search or uploaded A3M, and searched or uploaded templates.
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

Select **Generate Structures**, then **Full Models On Local GPU**. ColabFold defaults to five models across five seeds, giving 25 samples. ESMFold2 defaults to 25 seeds, one diffusion sample per seed, 20 trunk passes, and 200 sampling steps. Multiple seeds do not guarantee distinct conformations.

Both accept one standard amino acid sequence repeated in 2 to 8 identical chains, up to 2,000 total residues. These are application limits, not tested GPU capacity claims. The included example is `LVFFAEDVGSNKGAIIGLMVGGVVIA` in five chains, taken from the existing 2BEG prediction fixture. It supplies a sequence, not template coordinates.

Public ColabFold MSA or template search requires an explicit checkbox because it sends the sequence to the upstream search service. Searches run serially. Uploaded A3M files must contain the query as their first row and span one unique chain; the runner adds the homomer multiplicity. Use no templates or upload up to four PDB template files. Uploaded alignments and templates are sent only to the runner on this computer. Model and CCD downloads still require internet access.

One run is active at a time, avoiding competing model allocations. Pause terminates inference and preserves validated samples already written to disk. An unfinished sample runs again. Resume skips completed model/seed pairs. Restarting the bridge converts any interrupted active run to Paused. If a forced shutdown leaves an engine running, a filesystem lock blocks new inference until that process exits. Reconnect and choose the run under **Saved Prediction Runs**. The default location is `~/.local/amyloid-predictions`; `--data-dir` changes it. Runs are not automatically deleted.

Download a ZIP after completion or pause. It includes the input configuration, completed structures, confidence scores, upstream artifacts, recorded software versions, weight identifiers, integrity hashes, and missing-versus-completed sample counts. Full ESMFold2 retains both original mmCIF and converted PDB coordinates. ColabFold records SHA-256 hashes of the actual AF2 parameter files. Native logs remain in the local run folder; they are not included in the download.

**Analyze Local Predictions** transfers the PDB files into the existing on-device analysis inputs. Then select **Analyze On My Device** to calculate descriptors, warnings, clustering, and candidate ranking. Prediction outputs and post-prediction reports are separate exports.

## Pinned Settings

ColabFold source: `84c27d9cc500489fd9b97545d2325b9d00f251d5`, version 1.6.3. AF2 model type: `alphafold2_multimer_v3`. Default three recycles, zero recycle early-stop tolerance, native multimer ranking, no Amber relaxation. Uploaded alignments use the non-single-sequence MSA setting so upstream does not discard homologs. The fetched MSA is reused for later seeds and resumes when available. AF2 weights are downloaded by upstream and hashed in each run.

ESM source: `d49ee4606ea4a95a8bc7388171a6e21fefdf1c26`. Checkpoint: `biohub/ESMFold2` at `69869f737beffec5294845ede23db5fc0b4f509e`, including the bundled ESMC 6B and pinned CCD. Native FP8 language model storage with upstream GPU upcasting where needed; reference kernel backend; `lm_dropout=0.3`. No browser quantization or replacement confidence head.

The original benchmark recipe can be compared later. Do not interpret these defaults as reproducing the benchmark's successful candidate rates. AlphaFold 3 generation is still outside this integration.

## Verification

```sh
python3 -m unittest discover -s services/prediction -p 'test_*.py' -v
npm run typecheck
node --import tsx --test tests/native-prediction.test.ts tests/amyloid-prediction.test.ts
npx playwright test tests/browser/native-prediction.spec.ts tests/browser/amyloid-prediction.spec.ts
```

The automated browser and subprocess tests use simulated engines. On an actual CUDA system, first request one model and one seed from ColabFold, then one ESMFold2 seed. Verify both complete, download each ZIP, and pass its PDB through the existing descriptor calculation before increasing the batch. A full 25-sample run should be benchmarked there, including peak GPU memory and wall time. No native performance estimate is implied by the protocol tests.
