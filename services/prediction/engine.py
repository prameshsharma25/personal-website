"""Run upstream GPU implementations in their own Python environments.

No model weights or sequence data pass through the website's server.
"""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import time

from protocol import (ENGINES, AF3_ENGINES, COLABFOLD_VERSION, COLABFOLD_REVISION, ESM_REVISION, ESM_CHECKPOINT, ESM_WEIGHTS,
                      atomic_json, planned, prediction_lock, provenance, read_records, save_record, validate_request)


def require_gpu(engine):
    if engine in AF3_ENGINES:
        import af3
        return af3.probe()
    if engine == "colabfold":
        os.environ["JAX_PLATFORMS"] = "cuda"
        # The wrapper remains alive while the ColabFold child uses the GPU.
        # A tiny readiness operation must not reserve JAX's usual memory pool.
        os.environ["XLA_PYTHON_CLIENT_PREALLOCATE"] = "false"
        import jax
        if importlib.metadata.version("colabfold") != COLABFOLD_VERSION:
            raise RuntimeError(f"Install ColabFold {COLABFOLD_VERSION} in this environment.")
        distribution = importlib.metadata.distribution("colabfold")
        direct = json.loads(distribution.read_text("direct_url.json") or "{}")
        if direct.get("vcs_info", {}).get("commit_id") != COLABFOLD_REVISION:
            raise RuntimeError("Install the pinned ColabFold source in requirements-colabfold.txt.")
        devices = jax.devices("gpu")
        if not devices:
            raise RuntimeError("No CUDA GPU is available to JAX.")
        import jax.numpy as jnp
        check = jax.device_put(jnp.ones(1), devices[0])
        (check + 1).block_until_ready()
        return {"name": devices[0].device_kind, "backend": "CUDA / JAX"}
    import torch
    if not torch.cuda.is_available() or not torch.version.cuda:
        raise RuntimeError("This full ESMFold2 runner requires a CUDA GPU. CPU inference is disabled.")
    distribution = importlib.metadata.distribution("esm")
    direct = json.loads(distribution.read_text("direct_url.json") or "{}")
    if direct.get("vcs_info", {}).get("commit_id") != ESM_REVISION:
        raise RuntimeError("Install the pinned Biohub source listed in requirements-esm.txt.")
    # Actually submit a GPU operation, rather than trusting a device name alone.
    torch.ones(1, device="cuda").add_(1)
    torch.cuda.synchronize()
    props = torch.cuda.get_device_properties(0)
    return {"name": props.name, "backend": "CUDA / PyTorch", "memoryBytes": props.total_memory}


def colabfold_command(config, input_path, output_path, seed, models):
    args = [sys.executable, "-m", "colabfold.batch", str(input_path), str(output_path),
            "--model-type", "alphafold2_multimer_v3", "--num-models", str(len(models)),
            "--model-order", ",".join(map(str, models)), "--num-seeds", "1",
            "--random-seed", str(seed), "--num-recycle", str(config["recycles"]),
            "--recycle-early-stop-tolerance", "0", "--rank", "multimer",
            "--pair-mode", config["pair_mode"], "--msa-mode",
            "single_sequence" if config["msa"] == "single" else "mmseqs2_uniref_env"]
    if config["templates"] != "none":
        args.append("--templates")
    if config["templates"] == "upload":
        args += ["--custom-template-path", str(input_path.parent / "templates")]
    return args


def prepare_inputs(config, directory):
    input_path = directory / ("input.a3m" if config["msa"] == "upload" else "input.fasta")
    if config["msa"] == "upload":
        input_path.write_text(f"#{len(config['sequence'])}\t{config['copies']}\n" + config["a3m"])
    else:
        input_path.write_text(">amyloid\n" + ":".join([config["sequence"]] * config["copies"]) + "\n")
    if config["template_files"]:
        (directory / "templates").mkdir(exist_ok=True)
        for template in config["template_files"]:
            (directory / "templates" / template["name"]).write_text(template["text"])
    return input_path


def collect_colabfold(directory, config, output, seed, gpu, elapsed, pending=False):
    found = set()
    # Only final unrelaxed coordinates, not recycle snapshots or relaxed duplicates.
    for path in sorted(output.glob("*_unrelaxed_*.pdb")):
        match = re.search(r"_model_([1-5])_seed_(\d+)\.pdb$", path.name)
        if not match or int(match[2]) != seed or int(match[1]) not in config["models"]:
            continue
        key = f"colabfold-model-{match[1]}-seed-{seed}"
        if key in found:
            raise RuntimeError("Duplicate ColabFold model output.")
        if (directory / "records" / f"{key}.json").is_file():
            found.add(key)
            continue
        score_path = path.with_name(path.name.replace("_unrelaxed_", "_scores_")).with_suffix(".json")
        try:
            scores = json.loads(score_path.read_text())
            save_record(directory, config, key, path.read_text(), scores,
                        dict(seed=seed, model=int(match[1]), gpu=gpu, elapsedSeconds=elapsed,
                             completedAt=time.time(), upstreamFilename=path.name))
        except (OSError, ValueError):
            if pending:
                continue  # The upstream process may still be writing this sample.
            raise
        found.add(key)
    return found


def run_colabfold(directory, config, gpu, lock_fd=None):
    original_input = prepare_inputs(config, directory)
    input_path = original_input
    if config["msa"] == "search" and (directory / "searched.a3m").is_file():
        input_path = directory / "searched.a3m"
    completed = {record["id"] for record in read_records(directory, config)}
    for seed in range(config["seed"], config["seed"] + config["seed_count"]):
        missing = [m for m in config["models"] if f"colabfold-model-{m}-seed-{seed}" not in completed]
        if not missing:
            continue
        # A new attempt directory prevents upstream .done files hiding missing outputs.
        output = directory / "upstream" / f"seed-{seed}-attempt-{time.time_ns()}"
        output.mkdir(parents=True)
        command = colabfold_command(config, input_path, output, seed, missing)
        atomic_json(directory / "stage.json", {"message": f"ColabFold: Seed {seed}, Models {', '.join(map(str, missing))}"})
        start = time.monotonic()
        process = None
        try:
            process = subprocess.Popen(command, cwd=directory, env=dict(os.environ, JAX_PLATFORMS="cuda"),
                                       pass_fds=() if lock_fd is None else (lock_fd,))
            while process.poll() is None:
                collect_colabfold(directory, config, output, seed, gpu, time.monotonic() - start, pending=True)
                time.sleep(1)
            if process.returncode:
                raise subprocess.CalledProcessError(process.returncode, command)
        finally:
            # Preserve valid outputs even if a later model fails or the run is stopped.
            if process is not None and process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
            completed |= collect_colabfold(directory, config, output, seed, gpu, time.monotonic() - start,
                                          pending=process is None or process.returncode != 0)
        if any(f"colabfold-model-{m}-seed-{seed}" not in completed for m in missing):
            raise RuntimeError("ColabFold exited without every requested model output.")
        # Reuse the searched MSA across seeds. Template searches remain explicit and serial.
        generated_msas = list(output.glob("*.a3m"))
        if config["msa"] == "search" and generated_msas:
            input_path = directory / "searched.a3m"
            shutil.copyfile(generated_msas[0], input_path)
    # Record the exact AF2 weight files used without shipping large parameters.
    from colabfold.download import default_data_dir
    hashes = {}
    for model in config["models"]:
        file = Path(default_data_dir) / "params" / f"params_model_{model}_multimer_v3.npz"
        if not file.is_file():
            raise RuntimeError(f"Cannot record the weights for model {model}.")
        digest = hashlib.sha256()
        with file.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(block)
        hashes[file.name] = digest.hexdigest()
    atomic_json(directory / "weights.json", hashes)


def run_esmfold(directory, config, gpu):
    import torch
    from esm.models.esmfold2 import EsmFold2Model, ESMFold2InputBuilder, ProteinInput, StructurePredictionInput
    from esm.utils.msa import MSA
    from biotite.structure.io import pdb, pdbx
    from io import StringIO
    from huggingface_hub import snapshot_download

    atomic_json(directory / "stage.json", {"message": "Loading Full ESMFold2 And ESMC 6B"})
    checkpoint = snapshot_download(ESM_CHECKPOINT, revision=ESM_WEIGHTS,
                                   allow_patterns=["*.json", "*.safetensors", "ccd.pkl"])
    model = EsmFold2Model.from_pretrained(checkpoint, device="cuda", esmc_precision="fp8").eval()
    # Never quietly run an experimental small tower under the full model's name.
    if model.config.esmc_config is None or model.config.esmc_config.hidden_size != 2560:
        raise RuntimeError("The checkpoint does not contain the expected ESMC 6B language model.")
    model.set_kernel_backend(None)
    # The upstream environment variable would override the pinned CCD cache.
    from esm.models.esmfold2 import conformers
    conformers.CCD_PICKLE_PATH = Path(checkpoint) / "ccd.pkl"
    builder = ESMFold2InputBuilder(ccd_cache=Path(checkpoint))
    msa = None
    if config["msa"] == "upload":
        (directory / "input.a3m").write_text(config["a3m"])
        msa = MSA.from_a3m(path=directory / "input.a3m")
    request = StructurePredictionInput(sequences=[ProteinInput(
        id=[chr(65 + i) for i in range(config["copies"])], sequence=config["sequence"], msa=msa)])
    completed = {record["id"] for record in read_records(directory, config)}
    for seed in range(config["seed"], config["seed"] + config["seed_count"]):
        key = f"esmfold2_full-model-6b-seed-{seed}"
        if key in completed:
            continue
        atomic_json(directory / "stage.json", {"message": f"ESMFold2: Seed {seed}"})
        start = time.monotonic()
        with torch.inference_mode():
            result = builder.fold(model, request, num_loops=config["loops"], num_sampling_steps=config["steps"],
                                  num_diffusion_samples=1, seed=seed, lm_dropout=0.3)
        torch.cuda.synchronize()
        cif = result.complex.to_mmcif()
        atoms = pdbx.get_structure(pdbx.CIFFile.read(StringIO(cif)), model=1, extra_fields=["b_factor"])
        pdb_file = pdb.PDBFile()
        pdb_file.set_structure(atoms)
        output = StringIO()
        pdb_file.write(output)
        scores = {"plddt": (result.plddt.detach().float().cpu().reshape(-1) * 100).tolist(),
                  "ptm": float(result.ptm) if result.ptm is not None else None,
                  "iptm": float(result.iptm) if result.iptm is not None else None,
                  "pae": result.pae.detach().float().cpu().tolist() if result.pae is not None else None}
        (directory / "structures").mkdir(exist_ok=True)
        (directory / "structures" / f"{key}.cif").write_text(cif)
        save_record(directory, config, key, output.getvalue(), scores,
                    dict(seed=seed, model="ESMC 6B", gpu=gpu, elapsedSeconds=time.monotonic() - start,
                         completedAt=time.time(), cifSha256=hashlib.sha256(cif.encode()).hexdigest()))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--probe", choices=ENGINES)
    parser.add_argument("--job", type=Path)
    args = parser.parse_args()
    if args.probe:
        try:
            print(json.dumps({"ready": True, "gpu": require_gpu(args.probe)}))
        except Exception as error:
            print(json.dumps({"ready": False, "reason": str(error)}))
        return
    directory = args.job.resolve()
    with prediction_lock(directory.parent) as lock_fd:
        run_job(directory, lock_fd)


def run_job(directory, lock_fd):
    config = validate_request(json.loads((directory / "config.json").read_text()))
    gpu = require_gpu(config["engine"])
    versions = {}
    for package in ("colabfold", "alphafold-colabfold", "jax", "jaxlib", "esm", "torch", "biotite", "numpy", "alphafold3", "gemmi"):
        try:
            versions[package] = importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError:
            pass
    atomic_json(directory / "provenance.json", dict(provenance(config), packages=versions, gpu=gpu))
    def interrupt(_signum, _frame):
        raise KeyboardInterrupt("Prediction paused")
    signal.signal(signal.SIGTERM, interrupt)
    if config["engine"] == "colabfold":
        run_colabfold(directory, config, gpu, lock_fd)
    elif config["engine"] in AF3_ENGINES:
        import af3
        af3.run(directory, config, gpu, lock_fd)
    else:
        run_esmfold(directory, config, gpu)
    if len(read_records(directory, config)) != len(planned(config)):
        raise RuntimeError("The prediction batch is incomplete.")
    atomic_json(directory / "finished.json", {"completedAt": time.time()})


if __name__ == "__main__":
    main()
