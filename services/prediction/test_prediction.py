"""CPU-only contract tests. These simulate predictions, not model quality or speed."""
import hashlib
import http.client
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import types
import unittest
from unittest.mock import patch
import zipfile

import engine
import protocol
import server


def config(**overrides):
    return protocol.validate_request(dict(dict(engine="colabfold", sequence="ACD", copies=2,
                                               seed_count=2, seed=0, models=[1], msa="single"), **overrides))


def coordinates(sequence="ACD", copies=2):
    names = {v: k for k, v in protocol.RESIDUES.items()}
    lines = []
    for chain in range(copies):
        for residue, code in enumerate(sequence, 1):
            for atom in ("N", "CA", "C", "O"):
                lines.append(f"ATOM  {len(lines)+1:5d} {atom:^4s} {names[code]} {chr(65+chain)}{residue:4d}    "
                             f"{residue:8.3f}{chain:8.3f}{0:8.3f}{1:6.2f}{80:6.2f}          {atom[0]:>2s}")
    return "\n".join(lines) + "\nEND\n"


class ProtocolTests(unittest.TestCase):
    def test_defaults_produce_25_per_engine_with_different_model_seed_recipes(self):
        cf = protocol.validate_request(dict(engine="colabfold", sequence="ACD", copies=2, seed_count=5, seed=0, allow_search=True))
        esm = protocol.validate_request(dict(engine="esmfold2_full", sequence="ACD", copies=2, seed_count=25, seed=0))
        self.assertEqual(len(set(protocol.planned(cf))), 25)
        self.assertEqual(len(set(protocol.planned(esm))), 25)
        self.assertEqual(cf["models"], [1, 2, 3, 4, 5])
        self.assertEqual(esm["loops"], 20)
        self.assertIn("Unverified", protocol.provenance(esm)["benchmarkParity"])

    def test_reject_invalid_inputs_before_model_loading(self):
        base = config()
        cases = [dict(copies=True), dict(seed_count=26), dict(sequence="ACX"), dict(sequence="A" * 1001),
                 dict(models=[1, 1]), dict(models=[{}]), dict(seed=-1), dict(seed=2147483647),
                 dict(sequence=">first\nACD\n>second\nACD"), dict(msa="search"), dict(templates="search"),
                 dict(engine="esmfold2_full", templates="upload"), dict(engine="esmfold2_full", msa="search", allow_search=True)]
        for changes in cases:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                protocol.validate_request(dict(base, **changes))

    def test_search_consent_and_uploaded_homomer_alignment(self):
        cfg = protocol.validate_request(dict(config(), msa="upload", a3m=">query\nACD\n>homolog\nAcCD\n"))
        with tempfile.TemporaryDirectory() as temp:
            path = engine.prepare_inputs(cfg, Path(temp))
            self.assertTrue(path.read_text().startswith("#3\t2\n"))
            self.assertIn("AcCD", path.read_text())
            command = engine.colabfold_command(cfg, path, Path(temp) / "out", 0, [1])
            # Upstream explicitly discards the supplied alignment in single_sequence mode.
            self.assertEqual(command[command.index("--msa-mode") + 1], "mmseqs2_uniref_env")
        for text in (">q\nADC\n", ">q\nACD\n>h\nAC\n", "ACD"):
            with self.assertRaises(ValueError):
                protocol.a3m_text(text, "ACD")
        cfg = protocol.validate_request(dict(config(), msa="search", templates="search", allow_search=True))
        self.assertTrue(cfg["allow_search"])

    def test_all_models_and_custom_templates_are_explicit(self):
        cfg = protocol.validate_request(dict(config(), models=[1, 3, 5], templates="upload",
                                            template_files=[dict(name="../../secret", text=coordinates())]))
        with tempfile.TemporaryDirectory() as temp:
            path = engine.prepare_inputs(cfg, Path(temp))
            self.assertTrue((Path(temp) / "templates/template_1.pdb").exists())
            args = engine.colabfold_command(cfg, path, Path(temp) / "output", 4, [3, 5])
            for flag, value in (("--model-order", "3,5"), ("--num-models", "2"), ("--random-seed", "4"),
                                ("--num-seeds", "1"), ("--recycle-early-stop-tolerance", "0")):
                self.assertEqual(args[args.index(flag) + 1], value)
            self.assertIn("--templates", args)
            self.assertEqual(args[args.index("--custom-template-path") + 1], str(Path(temp) / "templates"))

    def test_only_valid_complete_structures_and_scores_are_checkpoints(self):
        cfg = config()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            key = protocol.planned(cfg)[0]
            for text, scores in ((coordinates(copies=1), [80] * 6), (coordinates(), [80]),
                                 (coordinates(), [float("nan")] * 6)):
                with self.assertRaises(ValueError):
                    protocol.save_record(root, cfg, key, text, {"plddt": scores}, {})
            protocol.save_record(root, cfg, key, coordinates(), {"plddt": [80] * 6}, {})
            self.assertEqual(len(protocol.read_records(root, cfg)), 1)
            (root / "scores" / f"{key}.json").write_text('{}')
            with self.assertRaisesRegex(ValueError, "confidence"):
                protocol.read_records(root, cfg)

    def test_partial_colabfold_output_and_existing_checkpoints(self):
        cfg = config()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            output = root / "upstream"
            output.mkdir()
            pdb = output / "amyloid_unrelaxed_rank_001_alphafold2_multimer_v3_model_1_seed_000.pdb"
            pdb.write_text(coordinates())
            self.assertEqual(engine.collect_colabfold(root, cfg, output, 0, {}, 1, pending=True), set())
            scores = pdb.with_name(pdb.name.replace("_unrelaxed_", "_scores_")).with_suffix(".json")
            scores.write_text(json.dumps({"plddt": [80] * 6}))
            engine.collect_colabfold(root, cfg, output, 0, {}, 1)
            record = root / "records" / f"{protocol.planned(cfg)[0]}.json"
            saved = record.read_bytes()
            engine.collect_colabfold(root, cfg, output, 0, {}, 9)
            self.assertEqual(record.read_bytes(), saved)


class Tensor:
    def __init__(self, values): self.values = values
    def detach(self): return self
    def float(self): return self
    def cpu(self): return self
    def reshape(self, *_): return self
    def __mul__(self, number): return Tensor([v * number for v in self.values])
    def tolist(self): return self.values


class EsmAdapterTests(unittest.TestCase):
    def test_full_checkpoint_parameters_confidence_scale_and_resume(self):
        """Exercise the real adapter through fake upstream APIs, with no weight download."""
        from contextlib import nullcontext
        calls, downloads, devices = [], [], []
        result = types.SimpleNamespace(complex=types.SimpleNamespace(to_mmcif=lambda: "data_native"),
                                       plddt=Tensor([0.8] * 6), ptm=0.7, iptm=0.6, pae=Tensor([[0] * 6] * 6))
        class Model:
            config = types.SimpleNamespace(esmc_config=types.SimpleNamespace(hidden_size=2560))
            @classmethod
            def from_pretrained(cls, path, **kwargs):
                devices.append(kwargs); return cls()
            def eval(self): return self
            def set_kernel_backend(self, value): self.backend = value
        class Builder:
            def __init__(self, ccd_cache): self.ccd_cache = ccd_cache
            def fold(self, model, request, **kwargs): calls.append((request, kwargs)); return result
        class PDB:
            def set_structure(self, atoms): pass
            def write(self, target): target.write(coordinates())
        def download(*args, **kwargs): downloads.append((args, kwargs)); return "/pinned/checkpoint"
        modules = {
            "torch": types.SimpleNamespace(inference_mode=nullcontext, cuda=types.SimpleNamespace(synchronize=lambda: None)),
            "esm.models.esmfold2": types.SimpleNamespace(EsmFold2Model=Model, ESMFold2InputBuilder=Builder,
                ProteinInput=lambda **kw: kw, StructurePredictionInput=lambda **kw: kw, conformers=types.SimpleNamespace()),
            "esm.utils.msa": types.SimpleNamespace(MSA=types.SimpleNamespace(from_a3m=lambda path: path.read_text())),
            "biotite.structure.io": types.SimpleNamespace(pdb=types.SimpleNamespace(PDBFile=PDB),
                pdbx=types.SimpleNamespace(CIFFile=types.SimpleNamespace(read=lambda _: None), get_structure=lambda *a, **kw: None)),
            "huggingface_hub": types.SimpleNamespace(snapshot_download=download),
        }
        cfg = protocol.validate_request(dict(config(), engine="esmfold2_full", msa="upload", a3m=">q\nACD\n"))
        with tempfile.TemporaryDirectory() as temp, patch.dict(sys.modules, modules):
            root = Path(temp)
            engine.run_esmfold(root, cfg, {"name": "Simulated CUDA"})
            self.assertEqual([kw["seed"] for _, kw in calls], [0, 1])
            self.assertTrue(all(kw["num_loops"] == 20 and kw["num_sampling_steps"] == 200 and kw["num_diffusion_samples"] == 1 for _, kw in calls))
            self.assertEqual(calls[0][0]["sequences"][0]["id"], ["A", "B"])
            self.assertEqual(devices[0]["device"], "cuda")
            self.assertEqual(downloads[0][0][0], protocol.ESM_CHECKPOINT)
            self.assertEqual(downloads[0][1]["revision"], protocol.ESM_WEIGHTS)
            records = protocol.read_records(root, cfg)
            self.assertEqual(records[0]["meanPlddt"], 80)
            calls.clear()
            engine.run_esmfold(root, cfg, {})
            self.assertEqual(calls, [])
            (root / "structures" / f"{records[0]['id']}.cif").unlink()
            with self.assertRaisesRegex(ValueError, "mmCIF"):
                protocol.read_records(root, cfg)


class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        # A real subprocess and filesystem, but explicitly simulated model output.
        (self.root / "engine.py").write_text(f'''
import json, sys, time
from pathlib import Path
sys.path.insert(0, {str(Path(__file__).resolve().parent)!r})
from protocol import validate_request, planned, read_records, save_record, atomic_json
if "--probe" in sys.argv:
    print(json.dumps({{"ready": True, "gpu": {{"name": "SIMULATED", "backend": "test"}}}})); sys.exit(0)
root = Path(sys.argv[sys.argv.index("--job") + 1])
cfg = validate_request(json.loads((root / "config.json").read_text()))
done = {{r["id"] for r in read_records(root, cfg)}}
atomic_json(root / "provenance.json", {{"engine": "SIMULATED TEST ONLY"}})
for key in planned(cfg):
    if key in done: continue
    time.sleep(0.4)
    save_record(root, cfg, key, {coordinates()!r}, {{"plddt": [80] * 6}}, {{"seed": 0, "model": 1}})
atomic_json(root / "finished.json", {{"completedAt": time.time()}})
''')
        self.here = patch.object(server, "HERE", self.root)
        self.here.start()
        self.runner = server.Runner(self.root / "runs", {"colabfold": sys.executable})

    def tearDown(self):
        if self.runner.active: self.runner.stop(self.runner.active)
        self.here.stop()
        self.temp.cleanup()

    def until(self, condition):
        for _ in range(150):
            if condition(): return
            time.sleep(0.03)
        self.fail("Timed out waiting for simulated prediction")

    def test_interpreter_paths_preserve_virtual_environment_symlinks(self):
        python = self.root / "venv" / "bin" / "python"
        python.parent.mkdir(parents=True)
        python.symlink_to(sys.executable)
        self.assertEqual(server.interpreter_path(python), str(python.absolute()))
        self.assertNotEqual(server.interpreter_path(python), str(python.resolve()))

    def test_corrupt_run_does_not_prevent_starting_runner(self):
        directory = self.runner.directory / ("b" * 32)
        directory.mkdir()
        (directory / "state.json").write_text("{")
        restarted = server.Runner(self.runner.directory, {})
        self.assertEqual(restarted.runs()[0]["status"], "failed")

    def test_surviving_engine_lock_blocks_a_second_gpu_job_and_probe(self):
        with protocol.prediction_lock(self.runner.directory):
            self.assertFalse(self.runner.health()["colabfold"]["ready"])
            with self.assertRaisesRegex(ValueError, "still running"):
                self.runner.create(config())
        self.assertTrue(self.runner.health()["colabfold"]["ready"])

    def test_no_gpu_blocks_jobs_and_never_creates_run_directory(self):
        with patch.object(self.runner, "health", return_value={"colabfold": {"ready": False, "reason": "No CUDA"}}):
            with self.assertRaisesRegex(ValueError, "No CUDA"): self.runner.create(config())
        self.assertEqual([p for p in self.runner.directory.iterdir() if p.is_dir()], [])

    def test_pause_resume_export_and_restart_use_completed_samples(self):
        run = self.runner.create(config())
        identifier = run["id"]
        with self.assertRaisesRegex(ValueError, "Another"): self.runner.create(config())
        self.until(lambda: self.runner.snapshot(identifier)["completed"] == 1)
        paused = self.runner.stop(identifier)
        self.assertEqual(paused["status"], "paused")
        self.assertEqual(paused["completed"], 1)
        first = self.runner.path(identifier) / "records" / f"{protocol.planned(config())[0]}.json"
        saved = first.read_bytes()
        with zipfile.ZipFile(io.BytesIO(self.runner.export(identifier))) as archive:
            summary = json.loads(archive.read("run-summary.json"))
            self.assertEqual(summary["completed"], 1)
            self.assertEqual(summary["total"], 2)
            self.assertIn("provenance.json", archive.namelist())
        old_time = paused["elapsedSeconds"]
        self.runner = server.Runner(self.runner.directory, self.runner.interpreters)
        self.runner.start(identifier)
        self.until(lambda: self.runner.active is None)
        result = self.runner.snapshot(identifier)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["completed"], 2)
        self.assertGreater(result["elapsedSeconds"], old_time)
        self.assertEqual(first.read_bytes(), saved)
        with zipfile.ZipFile(io.BytesIO(self.runner.export(identifier))) as archive:
            self.assertEqual(len([n for n in archive.namelist() if n.endswith('.pdb')]), 2)
            self.assertEqual(len([n for n in archive.namelist() if n.startswith('scores/')]), 2)
            self.assertNotIn("engine.log", archive.namelist())

    def test_restart_marks_interrupted_run_paused(self):
        identifier = "a" * 32
        root = self.runner.directory / identifier
        root.mkdir()
        protocol.atomic_json(root / "config.json", config())
        protocol.atomic_json(root / "state.json", dict(status="running", createdAt=0, elapsedSeconds=12))
        restarted = server.Runner(self.runner.directory, {})
        self.assertEqual(restarted.snapshot(identifier)["status"], "paused")
        self.assertEqual(restarted.snapshot(identifier)["elapsedSeconds"], 12)

    def test_http_requires_origin_host_and_token_and_handles_preflight(self):
        httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        httpd.runner, httpd.token, httpd.origins = self.runner, "x" * 43, {"https://prameshsharma.com"}
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        def request(method, path, headers=None, body=None):
            client = http.client.HTTPConnection("127.0.0.1", httpd.server_port, timeout=10)
            client.request(method, path, body=body, headers=headers or {})
            response = client.getresponse()
            data = response.read()
            result = (response.status, dict(response.getheaders()), json.loads(data))
            client.close()
            return result
        good = {"Origin": "https://prameshsharma.com", "Authorization": "Bearer " + httpd.token}
        try:
            self.assertEqual(request("GET", "/health")[0], 403)
            self.assertEqual(request("GET", "/health", {"Origin": good["Origin"]})[0], 401)
            self.assertEqual(request("GET", "/health", dict(good, Authorization="Bearer é"))[0], 401)
            self.assertEqual(request("GET", "/health", dict(good, Host="evil.example"))[0], 403)
            self.assertEqual(request("GET", "/health", dict(good, Origin="https://evil.example"))[0], 403)
            status, headers, _ = request("OPTIONS", "/runs", {"Origin": good["Origin"]})
            self.assertEqual(status, 200)
            self.assertEqual(headers["Access-Control-Allow-Private-Network"], "true")
            self.assertEqual(request("GET", "/health", good)[2]["protocol"], 1)
            self.assertEqual(request("GET", "/runs/../../config.json", good)[0], 404)
            self.assertEqual(request("POST", "/runs", dict(good, **{"Content-Type": "application/json"}), "{")[0], 400)
            self.assertEqual(self.runner.runs(), [])
        finally:
            httpd.shutdown(); httpd.server_close(); thread.join()


if __name__ == "__main__":
    unittest.main()
