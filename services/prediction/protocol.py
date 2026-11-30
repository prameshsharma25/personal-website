"""Validated requests and durable output records for the local GPU runner."""
import hashlib
from contextlib import contextmanager
import fcntl
import json
import math
import os
import re
from pathlib import Path

COLABFOLD_VERSION = "1.6.3"
COLABFOLD_REVISION = "84c27d9cc500489fd9b97545d2325b9d00f251d5"
ESM_REVISION = "d49ee4606ea4a95a8bc7388171a6e21fefdf1c26"
ESM_CHECKPOINT = "biohub/ESMFold2"
ESM_WEIGHTS = "69869f737beffec5294845ede23db5fc0b4f509e"
AF3_ENGINES = ("af3_no_templates", "af3_templates")
ENGINES = ("colabfold", "esmfold2_full", *AF3_ENGINES)
AA = "ACDEFGHIKLMNPQRSTVWY"


@contextmanager
def prediction_lock(directory):
    """Prevent overlapping CUDA jobs, including engines surviving a bridge crash."""
    with (Path(directory) / ".gpu.lock").open("a+") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError("A local prediction engine is still running. Wait for it to exit before starting or resuming another run.") from None
        # Closing the descriptor releases the lock once any inheriting child also
        # exits. Do not explicitly unlock: ColabFold may outlive its wrapper.
        yield lock.fileno()


def integer(value, name, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"{name} must be an integer from {low} to {high}.")
    return value


def a3m_text(text, sequence):
    if not isinstance(text, str) or not 0 < len(text.encode()) <= 1024 * 1024:
        raise ValueError("Provide an A3M alignment up to 1 MiB.")
    rows, current = [], None
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith(">"):
            if current is not None:
                rows.append(current)
            current = ""
        elif current is None or not re.fullmatch(r"[A-Za-z.\-]+", line):
            raise ValueError("Invalid A3M. Upload an alignment for one chain sequence.")
        else:
            current += line
    if current is not None:
        rows.append(current)
    aligned = [re.sub(r"[a-z.]", "", row) for row in rows]
    if not aligned or aligned[0] != sequence:
        raise ValueError("The first A3M row must exactly match the protein sequence.")
    if len(rows) > 20000 or any(len(row) != len(sequence) for row in aligned):
        raise ValueError("A3M rows must span one chain, with at most 20,000 rows.")
    # Stable names prevent path/control characters in third party parsers.
    return "".join(f">sequence_{i}\n{row}\n" for i, row in enumerate(rows))


def validate_request(data):
    if not isinstance(data, dict) or data.get("engine") not in ENGINES:
        raise ValueError("Choose an installed ColabFold, ESMFold2, or official AF3 engine.")
    raw = data.get("sequence", "")
    if not isinstance(raw, str):
        raise ValueError("Enter a protein sequence.")
    lines = raw.strip().splitlines()
    if sum(line.startswith(">") for line in lines) > 1 or any(
        line.startswith(">") for line in lines[1:]
    ):
        raise ValueError("Use one sequence or one FASTA record.")
    sequence = re.sub(r"\s", "", "".join(line for line in lines if not line.startswith(">"))).upper()
    if not re.fullmatch(f"[{AA}]{{3,}}", sequence):
        raise ValueError("Use the 20 standard amino acids and at least three residues.")
    copies = integer(data.get("copies"), "Chain Copies", 2, 8)
    if len(sequence) * copies > 2000:
        raise ValueError("This runner accepts at most 2,000 total residues.")
    count = integer(data.get("seed_count"), "Seed Count", 1, 25)
    seed = integer(data.get("seed"), "Starting Seed", 0, 2147483647 - count + 1)
    if data["engine"] in AF3_ENGINES:
        templates = "search" if data["engine"] == "af3_templates" else "none"
        if data.get("msa", "af3") != "af3" or data.get("a3m") or data.get("template_files"):
            raise ValueError("Official AF3 requires its native MSA search. ColabFold alignments and uploaded templates are not used by this workflow.")
        if data.get("templates", templates) != templates:
            raise ValueError("The AF3 template setting must match the selected engine.")
        samples = integer(data.get("diffusion_samples", 5), "Samples Per Seed", 1, 5)
        return dict(engine=data["engine"], sequence=sequence, copies=copies, seed_count=count, seed=seed,
                    msa="af3", templates=templates, a3m="", template_files=[], allow_search=False,
                    diffusion_samples=samples, recycles=integer(data.get("recycles", 10), "Recycles", 1, 20))
    msa = data.get("msa", "search" if data["engine"] == "colabfold" else "single")
    templates = data.get("templates", "none")
    if msa not in ("single", "search", "upload") or templates not in ("none", "search", "upload"):
        raise ValueError("Unknown alignment or template mode.")
    if data["engine"] == "esmfold2_full" and (msa == "search" or templates != "none"):
        raise ValueError("ESMFold2 accepts a single sequence or uploaded A3M, without templates.")
    if (msa == "search" or templates == "search") and data.get("allow_search") is not True:
        raise ValueError("Allow sending this sequence to ColabFold before using public MSA or template search.")
    result = dict(engine=data["engine"], sequence=sequence, copies=copies,
                  seed_count=count, seed=seed, msa=msa, templates=templates,
                  allow_search=data.get("allow_search") is True)
    result["a3m"] = a3m_text(data.get("a3m"), sequence) if msa == "upload" else ""
    result["template_files"] = []
    if templates == "upload":
        files = data.get("template_files")
        if not isinstance(files, list) or not 1 <= len(files) <= 4:
            raise ValueError("Upload one to four PDB template files.")
        for i, entry in enumerate(files):
            text = entry.get("text") if isinstance(entry, dict) else None
            if not isinstance(text, str) or len(text.encode()) > 1024 * 1024 or "ATOM  " not in text:
                raise ValueError("Each template must be a PDB file up to 1 MiB.")
            result["template_files"].append({"name": f"template_{i + 1}.pdb", "text": text})
    if result["engine"] == "colabfold":
        models = data.get("models", [1, 2, 3, 4, 5])
        if not isinstance(models, list) or not models or any(type(m) is not int for m in models) or len(set(models)) != len(models):
            raise ValueError("Choose distinct ColabFold model numbers.")
        result["models"] = [integer(m, "Model", 1, 5) for m in models]
        result["recycles"] = integer(data.get("recycles", 3), "Recycles", 1, 20)
        result["pair_mode"] = data.get("pair_mode", "unpaired_paired")
        if result["pair_mode"] not in ("unpaired", "paired", "unpaired_paired"):
            raise ValueError("Unknown MSA pairing mode.")
    else:
        result["loops"] = integer(data.get("loops", 20), "Trunk Passes", 1, 40)
        result["steps"] = integer(data.get("steps", 200), "Sampling Steps", 15, 400)
    return result


def planned(config):
    return [f"{config['engine']}-model-{model}-seed-{seed}"
            for seed in range(config["seed"], config["seed"] + config["seed_count"])
            for model in (range(config["diffusion_samples"]) if config["engine"] in AF3_ENGINES else config.get("models", ["6b"]))]


def atomic_json(path, data):
    path = Path(path)
    temporary = path.with_suffix(".tmp")
    with temporary.open("w") as handle:
        json.dump(data, handle, allow_nan=False)
        handle.flush()
        os.fsync(handle.fileno())
    temporary.replace(path)


def read_records(directory, config):
    records = []
    for key in planned(config):
        path = directory / "records" / f"{key}.json"
        if not path.exists():
            continue
        record = json.loads(path.read_text())
        if record.get("id") != key or record.get("filename") != f"{key}.pdb":
            raise ValueError("Saved prediction metadata is invalid.")
        pdb = directory / "structures" / record["filename"]
        if not pdb.is_file() or hashlib.sha256(pdb.read_bytes()).hexdigest() != record["sha256"]:
            raise ValueError("A saved structure is missing or damaged. Its run cannot be marked complete.")
        scores = directory / "scores" / f"{key}.json"
        if not scores.is_file() or hashlib.sha256(scores.read_bytes()).hexdigest() != record.get("scoresSha256"):
            raise ValueError("Saved confidence scores are missing or damaged.")
        if config["engine"] == "esmfold2_full" or config["engine"] in AF3_ENGINES:
            cif = directory / "structures" / f"{key}.cif"
            if not cif.is_file() or hashlib.sha256(cif.read_bytes()).hexdigest() != record.get("cifSha256"):
                raise ValueError("The native mmCIF output is missing or damaged.")
        records.append(record)
    return records


RESIDUES = dict(zip("ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL".split(), "ARNDCQEGHILKMFPSTWYV"))


def validate_pdb(text, config):
    chains = {}
    for line in text.splitlines():
        if not line.startswith("ATOM  "):
            continue
        if not all(math.isfinite(float(line[start:start + 8])) for start in (30, 38, 46)):
            raise ValueError("Nonfinite predicted coordinates.")
        residue = chains.setdefault(line[21], {}).setdefault(line[22:27], [line[17:20], set()])
        residue[1].add(line[12:16].strip())
    if len(chains) != config["copies"]:
        raise ValueError("Predicted chain count differs from the request.")
    for residues in chains.values():
        if "".join(RESIDUES.get(r[0], "?") for r in residues.values()) != config["sequence"]:
            raise ValueError("Predicted sequence differs from the request.")
        if any(not {"N", "CA", "C", "O"} <= r[1] for r in residues.values()):
            raise ValueError("Incomplete predicted backbone.")


def save_record(directory, config, key, pdb, scores, metadata):
    validate_pdb(pdb, config)
    if key not in planned(config):
        raise ValueError("Unexpected prediction output.")
    plddt = scores.get("plddt")
    if not isinstance(plddt, list) or len(plddt) != len(config["sequence"]) * config["copies"] or any(
        not isinstance(v, (int, float)) or not math.isfinite(v) or not 0 <= v <= 100 for v in plddt
    ):
        raise ValueError("Invalid residue confidence scores.")
    for folder in ("structures", "records", "scores"):
        (directory / folder).mkdir(exist_ok=True)
    target = directory / "structures" / f"{key}.pdb"
    temporary = target.with_suffix(".tmp")
    temporary.write_text(pdb)
    temporary.replace(target)
    atomic_json(directory / "scores" / f"{key}.json", scores)
    atomic_json(directory / "records" / f"{key}.json", dict(
        id=key, filename=target.name, meanPlddt=sum(plddt) / len(plddt),
        sha256=hashlib.sha256(pdb.encode()).hexdigest(),
        scoresSha256=hashlib.sha256((directory / "scores" / f"{key}.json").read_bytes()).hexdigest(), **metadata))


def provenance(config):
    common = {"benchmarkParity": "Unverified. The benchmark's original prediction recipe is not available.",
              "precision": "Native upstream weights; no LocalFold quantization", "gpuRequired": True}
    if config["engine"] == "colabfold":
        return dict(common, engine="ColabFold", version=COLABFOLD_VERSION, sourceRevision=COLABFOLD_REVISION,
                    model="alphafold2_multimer_v3", models=config["models"], templates=config["templates"],
                    msa=config["msa"], pairMode=config["pair_mode"], recycles=config["recycles"],
                    recycleEarlyStopTolerance=0, rank="multimer", relaxation=False)
    if config["engine"] in AF3_ENGINES:
        return dict(common, engine="AlphaFold 3", implementation="Official Google DeepMind Python Pipeline",
                    msa="Official AF3 Jackhmmer Search", msaDatabases=["UniRef90", "MGnify", "small BFD", "UniProt"],
                    pairing="Upstream AF3", templates=config["templates"], recycles=config["recycles"],
                    diffusionSamplesPerSeed=config["diffusion_samples"], msaSearchLocation="Local CPU",
                    templateSearch="Upstream hmmsearch" if config["templates"] == "search" else "Disabled")
    return dict(common, engine="ESMFold2", model=ESM_CHECKPOINT, weightsRevision=ESM_WEIGHTS,
                sourceRevision=ESM_REVISION, languageModel="Bundled ESMC 6B", confidenceHead="Biohub native",
                esmcPrecision="fp8", kernelBackend="reference", loops=config["loops"], steps=config["steps"],
                diffusionSamplesPerSeed=1, lmDropout=0.3, msa=config["msa"], templates="none")
