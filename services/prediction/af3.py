"""Official AF3 CLI adapter. Native MSA search is never replaced by MMseqs2.

The installed upstream implementation owns search, pairing, templates and inference.
This module only constructs requests, checkpoints prepared inputs and collects output.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

from protocol import atomic_json, integer, read_records, save_record

AF3_REVISION = "ca7b2a3ba5584df8b334b824acb8d3b2c326e652"
# The pinned CLI resolves all database flags, including RNA paths, even for proteins.
DATABASE_FILES = (
    "bfd-first_non_consensus_sequences.fasta", "mgy_clusters_2022_05.fa",
    "uniprot_all_2021_04.fa", "uniref90_2022_05.fa",
    "nt_rna_2023_02_23_clust_seq_id_90_cov_80_rep_seq.fasta",
    "rfam_14_9_clust_seq_id_90_cov_80_rep_seq.fasta",
    "rnacentral_active_seq_id_90_cov_80_linclust.fasta", "pdb_seqres_2022_09_28.fasta",
)


def file_digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def installation():
    paths = {}
    for key in ("source", "model", "db"):
        value = os.environ.get(f"AMYLOID_AF3_{key.upper()}_DIR", "")
        if not value or not Path(value).is_dir():
            raise ValueError(f"Configure --af3-{key}-dir with the installed AF3 {key} directory.")
        paths[key] = Path(value).resolve()
    source = paths["source"]
    if not (source / "run_alphafold.py").is_file():
        raise ValueError("The AF3 source directory must contain run_alphafold.py.")
    revision = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
    changed = subprocess.check_output(["git", "-C", str(source), "status", "--porcelain", "--untracked-files=no"], text=True)
    if revision != AF3_REVISION or changed.strip():
        raise ValueError(f"Use an unchanged official AF3 checkout at {AF3_REVISION}.")
    import alphafold3
    if not any(Path(p).resolve().is_relative_to(source) for p in alphafold3.__path__):
        raise ValueError("Install the configured AF3 checkout in its Python environment using pip install -e .")
    missing = [name for name in DATABASE_FILES if not (paths["db"] / name).is_file()
               or (paths["db"] / name).stat().st_size == 0]
    if not (paths["db"] / "mmcif_files").is_dir() or not any((paths["db"] / "mmcif_files").iterdir()):
        missing.append("mmcif_files")
    if missing:
        raise ValueError("AF3 databases are missing: " + ", ".join(missing))
    if not any(p.is_file() and p.stat().st_size for p in paths["model"].glob("af3*.bin*")):
        raise ValueError("Install your authorized native AF3 parameter files in --af3-model-dir.")
    for binary in ("jackhmmer", "nhmmer", "hmmalign", "hmmsearch", "hmmbuild"):
        if not shutil.which(binary):
            raise ValueError(f"Install the upstream HMMER tools in the AF3 environment: missing {binary}.")
    import gemmi  # Required only in this engine's environment for the analysis PDB handoff.
    return paths


def probe():
    installation()
    if sys.platform != "linux":
        raise ValueError("This official AF3 runner requires Linux and a supported NVIDIA CUDA GPU.")
    os.environ["JAX_PLATFORMS"] = "cuda"
    os.environ["XLA_PYTHON_CLIENT_PREALLOCATE"] = "false"
    import jax
    import jax.numpy as jnp
    devices = jax.devices("gpu")
    if not devices:
        raise ValueError("No CUDA GPU is available to AF3.")
    capability = str(devices[0].compute_capability)
    if capability.startswith("gfx") or float(capability) < 8:
        raise ValueError("This AF3 runner uses upstream GPU defaults and requires NVIDIA compute capability 8.0 or newer.")
    (jax.device_put(jnp.ones(1), devices[0]) + 1).block_until_ready()
    return {"name": devices[0].device_kind, "backend": "CUDA / Official AF3"}


def fold_input(config):
    # Omitting BOTH MSA fields is what requests the official protein search.
    # Empty strings would silently request MSA-free inference instead.
    protein = {"id": [chr(65 + i) for i in range(config["copies"])], "sequence": config["sequence"]}
    if config["templates"] == "none":
        protein["templates"] = []
    return {"name": "amyloid", "dialect": "alphafold3", "version": 3,
            "modelSeeds": list(range(config["seed"], config["seed"] + config["seed_count"])),
            "sequences": [{"protein": protein}]}


def checked_prepared(value, config):
    if not isinstance(value, dict) or value.get("dialect") != "alphafold3":
        raise ValueError("AF3 did not produce a valid prepared input.")
    ids = []
    for item in value.get("sequences", []):
        protein = item.get("protein", {})
        if protein.get("sequence") != config["sequence"]:
            raise ValueError("Prepared AF3 input has a different sequence.")
        chain_ids = protein.get("id")
        ids.extend(chain_ids if isinstance(chain_ids, list) else [chain_ids])
        for field in ("unpairedMsa", "pairedMsa"):
            msa = protein.get(field)
            if not isinstance(msa, str) or not msa.strip().startswith(">"):
                raise ValueError(f"Official AF3 search did not produce {field}.")
        if not isinstance(protein.get("templates"), list):
            raise ValueError("Official AF3 template processing is incomplete.")
        if config["templates"] == "none" and protein["templates"]:
            raise ValueError("A template-free AF3 run unexpectedly contains templates.")
    if sorted(ids) != [chr(65 + i) for i in range(config["copies"])]:
        raise ValueError("Prepared AF3 input has different chains.")
    return value


def run_process(directory, paths, config, input_path, output_path, *, data_pipeline, lock_fd=None, poll=None):
    """Launch only the installed AF3 entry point, never a caller-supplied command."""
    if type(data_pipeline) is not bool:
        raise ValueError("Choose either AF3 data preparation or inference.")
    samples = integer(config["diffusion_samples"], "Samples Per Seed", 1, 5)
    recycles = integer(config["recycles"], "Recycles", 1, 20)
    env = dict(os.environ, XLA_PYTHON_CLIENT_PREALLOCATE="false",
               JAX_PLATFORMS="cpu" if data_pipeline else "cuda",
               JAX_COMPILATION_CACHE_DIR=str(directory.parent / "af3-compilation-cache"))
    # Audited: sys.executable is this worker's interpreter. installation() verifies
    # the locally configured AF3 checkout; neither comes from a browser request.
    # Paths are single flag values, numbers are bounded above, and no shell runs.
    # The audit rule flags sys.executable because it is not a string literal.
    process = subprocess.Popen(  # nosemgrep: python.lang.security.audit.dangerous-subprocess-use-audit
        [sys.executable, str(paths["source"] / "run_alphafold.py"),
         "--json_path=" + str(input_path), "--output_dir=" + str(output_path),
         "--model_dir=" + str(paths["model"]), "--db_dir=" + str(paths["db"]),
         "--run_data_pipeline=" + str(data_pipeline).lower(),
         "--run_inference=" + str(not data_pipeline).lower(),
         "--num_diffusion_samples=" + str(samples), "--num_recycles=" + str(recycles)],
        shell=False, cwd=paths["source"], env=env,
        pass_fds=() if lock_fd is None else (lock_fd,))
    try:
        while process.poll() is None:
            if poll:
                poll()
            time.sleep(1)
        if process.returncode:
            raise subprocess.CalledProcessError(process.returncode, process.args)
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        if poll:
            poll()


def prepare(directory, config, paths, lock_fd):
    target = directory / "af3-data.json"
    checkpoint = directory / "af3-data-checkpoint.json"
    identity = {"sourceRevision": AF3_REVISION, "sequence": config["sequence"],
                "copies": config["copies"], "templates": config["templates"]}
    if target.is_file() and checkpoint.is_file():
        saved = json.loads(checkpoint.read_text())
        if saved.get("input") != identity or saved.get("sha256") != hashlib.sha256(target.read_bytes()).hexdigest():
            raise ValueError("The saved AF3 MSA checkpoint is damaged or does not match this run.")
        return checked_prepared(json.loads(target.read_text()), config)
    original = directory / "af3-input.json"
    atomic_json(original, fold_input(config))
    output = directory / "upstream" / f"msa-attempt-{time.time_ns()}"
    output.mkdir(parents=True)
    atomic_json(directory / "stage.json", {"message": "AF3: Searching Local Databases With Jackhmmer"})
    run_process(directory, paths, config, original, output, data_pipeline=True, lock_fd=lock_fd)
    generated = output / "amyloid" / "amyloid_data.json"
    value = checked_prepared(json.loads(generated.read_text()), config)
    atomic_json(target, value)
    atomic_json(checkpoint, {"input": identity, "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
                             "completedAt": time.time()})
    return value


def convert_structure(path):
    import gemmi
    structure = gemmi.read_structure(str(path))
    if len(structure) != 1:
        raise ValueError("Expected exactly one model in an AF3 sample.")
    plddt = [atom.b_iso for chain in structure[0] for residue in chain
             for atom in residue if atom.name == "CA"]
    return structure.make_pdb_string(), plddt


def collect(directory, config, output, seed, gpu, elapsed, pending=False):
    for sample in range(config["diffusion_samples"]):
        key = f"{config['engine']}-model-{sample}-seed-{seed}"
        if (directory / "records" / f"{key}.json").is_file():
            continue
        folder = output / "amyloid" / f"seed-{seed}_sample-{sample}"
        stem = f"amyloid_seed-{seed}_sample-{sample}"
        try:
            cif = folder / f"{stem}_model.cif"
            summary = json.loads((folder / f"{stem}_summary_confidences.json").read_text())
            confidence = json.loads((folder / f"{stem}_confidences.json").read_text())
            pdb, plddt = convert_structure(cif)
            (directory / "structures").mkdir(exist_ok=True)
            native = directory / "structures" / f"{key}.cif"
            shutil.copyfile(cif, native)
            save_record(directory, config, key, pdb,
                        {"plddt": plddt, "plddtDefinition": "AF3 per-atom pLDDT at each C-alpha",
                         "summary": summary, "nativeConfidence": confidence},
                        {"seed": seed, "model": sample, "gpu": gpu, "elapsedSeconds": elapsed,
                         "completedAt": time.time(), "cifSha256": hashlib.sha256(native.read_bytes()).hexdigest()})
        except (OSError, ValueError, RuntimeError):
            if not pending:
                raise


def run(directory, config, gpu, lock_fd=None):
    paths = installation()
    prepared = prepare(directory, config, paths, lock_fd)
    # Keep native MSA headers and pairing fields byte-for-byte. Only the seed changes.
    manifest = json.loads((directory / "provenance.json").read_text())
    manifest.update(sourceRevision=AF3_REVISION,
                    preparedInputSha256=hashlib.sha256((directory / "af3-data.json").read_bytes()).hexdigest(),
                    databases=[{"file": name, "bytes": (paths["db"] / name).stat().st_size,
                                "modifiedNs": (paths["db"] / name).stat().st_mtime_ns} for name in DATABASE_FILES],
                    weights=[{"file": p.name, "bytes": p.stat().st_size,
                     "sha256": file_digest(p)}
                             for p in sorted(paths["model"].glob("af3*.bin*")) if p.is_file()])
    atomic_json(directory / "provenance.json", manifest)
    completed = {r["id"] for r in read_records(directory, config)}
    for seed in range(config["seed"], config["seed"] + config["seed_count"]):
        keys = {f"{config['engine']}-model-{n}-seed-{seed}" for n in range(config["diffusion_samples"])}
        if keys <= completed:
            continue
        output = directory / "upstream" / f"seed-{seed}-attempt-{time.time_ns()}"
        output.mkdir(parents=True)
        input_path = output / "input.json"
        atomic_json(input_path, dict(prepared, modelSeeds=[seed]))
        atomic_json(directory / "stage.json", {"message": f"AF3: Predicting Seed {seed} With Native MSA"})
        start = time.monotonic()
        run_process(directory, paths, config, input_path, output, data_pipeline=False, lock_fd=lock_fd,
                    poll=lambda: collect(directory, config, output, seed, gpu, time.monotonic() - start, pending=True))
        collect(directory, config, output, seed, gpu, time.monotonic() - start)
        completed = {r["id"] for r in read_records(directory, config)}
        if not keys <= completed:
            raise RuntimeError("AF3 exited without every requested diffusion sample.")
