"""Authenticated, loopback-only bridge to installed CUDA prediction engines."""
import argparse
import hmac
import io
import json
import os
from pathlib import Path
import re
import secrets
import signal
import subprocess
import sys
import threading
import time
import uuid
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from protocol import ENGINES, AF3_ENGINES, atomic_json, planned, prediction_lock, read_records, validate_request

HERE = Path(__file__).resolve().parent
MAX_BODY = 6 * 1024 * 1024


def interpreter_path(path):
    # Resolving a venv's python symlink selects the system interpreter and loses
    # the installed engine. Make the path absolute without dereferencing it.
    return str(Path(path).expanduser().absolute())


class Runner:
    def __init__(self, directory, interpreters, af3_paths=None):
        self.directory = Path(directory).resolve()
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.interpreters = interpreters
        self.af3_paths = af3_paths or {}
        self.lock = threading.RLock()
        self.active = None
        self.process = None
        self.capabilities = {}
        self.probe_lock = threading.Lock()
        self.probed_at = 0
        # A restart cannot leave a previous run pretending to be active.
        for directory in self.directory.iterdir():
            if directory.is_dir() and (directory / "state.json").is_file():
                try:
                    state = json.loads((directory / "state.json").read_text())
                    if not isinstance(state, dict):
                        continue
                except (OSError, ValueError):
                    continue  # Keep damaged runs available for inspection on disk.
                if state.get("status") == "running":
                    state.update(status="paused", message="Runner restarted. Resume to reuse saved samples.")
                    atomic_json(directory / "state.json", state)

    def environment(self, engine):
        env = dict(os.environ)
        env["PATH"] = str(Path(self.interpreters[engine]).parent) + os.pathsep + env.get("PATH", "")
        env["PYTHONUNBUFFERED"] = "1"
        if engine in AF3_ENGINES:
            for key, value in self.af3_paths.items():
                env[f"AMYLOID_AF3_{key.upper()}_DIR"] = str(value)
        return env

    def health(self):
        with self.probe_lock:
            # Never create a second CUDA context during inference just to poll health.
            if self.capabilities and (self.active or time.monotonic() - self.probed_at < 30):
                return self.capabilities
            try:
                with prediction_lock(self.directory):
                    pass
            except ValueError as error:
                return {engine: {"ready": False, "reason": str(error)} for engine in ENGINES}
            capabilities = {}
            for engine in ENGINES:
                if engine == "af3_templates" and "af3_no_templates" in capabilities:
                    capabilities[engine] = capabilities["af3_no_templates"]
                    continue
                python = self.interpreters.get(engine)
                if not python:
                    capabilities[engine] = {"ready": False, "reason": "No Python environment configured."}
                    continue
                try:
                    process = subprocess.run([python, str(HERE / "engine.py"), "--probe", engine],
                                             capture_output=True, text=True, timeout=45,
                                             env=self.environment(engine), cwd=HERE)
                    lines = process.stdout.strip().splitlines()
                    value = json.loads(lines[-1]) if lines else {}
                    if not isinstance(value, dict) or type(value.get("ready")) is not bool:
                        raise ValueError("GPU probe did not return a valid response.")
                    capabilities[engine] = value
                except (OSError, ValueError, subprocess.TimeoutExpired) as error:
                    capabilities[engine] = {"ready": False, "reason": str(error)[:400]}
            self.capabilities = capabilities
            self.probed_at = time.monotonic()
            return capabilities

    def path(self, identifier):
        if not re.fullmatch(r"[0-9a-f]{32}", identifier):
            raise ValueError("Invalid run ID.")
        path = self.directory / identifier
        if not (path / "config.json").is_file():
            raise FileNotFoundError("Run not found.")
        return path

    def snapshot(self, identifier):
        with self.lock:
            directory = self.path(identifier)
            config = json.loads((directory / "config.json").read_text())
            state = json.loads((directory / "state.json").read_text())
            records = read_records(directory, config)
            if state["status"] == "running" and (directory / "stage.json").is_file():
                state["message"] = json.loads((directory / "stage.json").read_text()).get("message", "Running")
            return dict(state, id=identifier, engine=config["engine"], total=len(planned(config)),
                        completed=len(records), records=records,
                        settings={k: v for k, v in config.items() if k not in ("template_files", "a3m")})

    def runs(self):
        result = []
        for directory in self.directory.iterdir():
            if re.fullmatch(r"[0-9a-f]{32}", directory.name):
                try:
                    run = self.snapshot(directory.name)
                    result.append({k: run[k] for k in ("id", "engine", "status", "completed", "total", "createdAt")})
                except (ValueError, OSError, KeyError):
                    # A damaged run cannot silently become complete; opening it returns its error.
                    result.append(dict(id=directory.name, engine="unknown", status="failed",
                                       completed=0, total=0, createdAt=0))
        return sorted(result, key=lambda r: r["createdAt"], reverse=True)

    def create(self, raw):
        config = validate_request(raw)
        with self.lock:
            self.check_ready(config["engine"])
            identifier = uuid.uuid4().hex
            directory = self.directory / identifier
            directory.mkdir(mode=0o700)
            atomic_json(directory / "config.json", config)
            atomic_json(directory / "state.json", dict(status="paused", createdAt=time.time(), elapsedSeconds=0))
            return self.start(identifier)

    def check_ready(self, engine):
        if self.active:
            raise ValueError("Another prediction run is active. Pause it before starting another.")
        with prediction_lock(self.directory):
            pass
        capability = self.health()[engine]
        if not capability["ready"]:
            raise ValueError(capability.get("reason", "A working CUDA GPU is required."))

    def start(self, identifier):
        with self.lock:
            directory = self.path(identifier)
            config = validate_request(json.loads((directory / "config.json").read_text()))
            state = json.loads((directory / "state.json").read_text())
            if state["status"] == "completed":
                return self.snapshot(identifier)
            self.check_ready(config["engine"])
            read_records(directory, config)  # Refuse corrupted saved output before launching anything.
            previous = state.get("elapsedSeconds", 0)
            state.update(status="running", message="Preparing GPU And Model Files", error=None)
            for name in ("finished.json", "stage.json"):
                (directory / name).unlink(missing_ok=True)
            atomic_json(directory / "state.json", state)
            log = (directory / "engine.log").open("ab")
            try:
                process = subprocess.Popen(
                    [self.interpreters[config["engine"]], str(HERE / "engine.py"), "--job", str(directory)],
                    cwd=directory, env=self.environment(config["engine"]), stdout=log,
                    stderr=subprocess.STDOUT, start_new_session=True)
            except OSError as error:
                state.update(status="failed", error=str(error), message="Could Not Start The Engine")
                atomic_json(directory / "state.json", state)
                raise
            finally:
                log.close()
            self.active, self.process = identifier, process
            threading.Thread(target=self.finish, args=(identifier, process, time.monotonic(), previous), daemon=True).start()
            return self.snapshot(identifier)

    def finish(self, identifier, process, started, previous):
        code = process.wait()
        with self.lock:
            directory = self.path(identifier)
            state = json.loads((directory / "state.json").read_text())
            config = json.loads((directory / "config.json").read_text())
            state["elapsedSeconds"] = previous + time.monotonic() - started
            try:
                complete = len(read_records(directory, config)) == len(planned(config))
                if code == 0 and complete and (directory / "finished.json").is_file():
                    state.update(status="completed", message="Prediction Completed", error=None)
                elif state["status"] != "paused":
                    state.update(status="failed", message="Prediction Stopped",
                                 error="The engine did not finish. See engine.log in the local run folder. Completed samples are retained.")
            except (OSError, ValueError) as error:
                state.update(status="failed", error=str(error))
            try:
                atomic_json(directory / "state.json", state)
            finally:
                if self.active == identifier:
                    self.active, self.process = None, None

    def stop(self, identifier):
        with self.lock:
            directory = self.path(identifier)
            if self.active != identifier:
                return self.snapshot(identifier)
            state = json.loads((directory / "state.json").read_text())
            state.update(status="paused", message="Paused. The current unfinished sample will run again.")
            atomic_json(directory / "state.json", state)
            process = self.process
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        # The monitor clears active only after recording elapsed time.
        deadline = time.monotonic() + 2
        while self.active == identifier and time.monotonic() < deadline:
            time.sleep(0.02)
        return self.snapshot(identifier)

    def export(self, identifier):
        with self.lock:
            if self.active == identifier:
                raise ValueError("Pause the run before downloading a consistent export.")
            directory = self.path(identifier)
            run = self.snapshot(identifier)
            if not run["records"]:
                raise ValueError("No completed structures to export yet.")
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("run-summary.json", json.dumps(run))
                for path in directory.rglob("*"):
                    if path.is_file() and not path.is_symlink() and path.suffix.lower() in (
                        ".pdb", ".cif", ".json", ".a3m", ".fasta", ".png", ".bib", ".csv", ".md"):
                        archive.write(path, path.relative_to(directory).as_posix())
            return buffer.getvalue()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_args):
        pass  # Neither credentials nor sequences belong in access logs.

    def send(self, status, value, binary=False):
        data = value if binary else json.dumps(value, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/zip" if binary else "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Connection", "close")
        if self.headers.get("Origin") in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()
        self.wfile.write(data)
        self.close_connection = True

    def allowed(self, preflight=False):
        port = self.server.server_port
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            self.send(403, {"error": "Invalid host."})
            return False
        if self.headers.get("Origin") not in self.server.origins:
            self.send(403, {"error": "This website origin is not allowed."})
            return False
        if not preflight and not hmac.compare_digest(self.headers.get("Authorization", "").encode(), ("Bearer " + self.server.token).encode()):
            self.send(401, {"error": "Paste the runner connection token from your terminal."})
            return False
        return True

    def do_OPTIONS(self):
        if self.allowed(preflight=True):
            self.send(200, {})

    def do_GET(self):
        self.handle_request(False)

    def do_POST(self):
        self.handle_request(True)

    def handle_request(self, post):
        if not self.allowed():
            return
        try:
            body = None
            if post:
                length = int(self.headers.get("Content-Length", "0"))
                if self.headers.get("Transfer-Encoding") or not 0 < length <= MAX_BODY:
                    raise ValueError("Request must contain JSON up to 6 MiB.")
                if self.headers.get("Content-Type") != "application/json":
                    raise ValueError("Expected application/json.")
                self.connection.settimeout(15)
                body = json.loads(self.rfile.read(length))
            runner = self.server.runner
            if self.path == "/health" and not post:
                return self.send(200, {"protocol": 1, "engines": runner.health()})
            if self.path == "/runs":
                return self.send(200, runner.create(body) if post else runner.runs())
            match = re.fullmatch(r"/runs/([0-9a-f]{32})(?:/(resume|stop|download|structures))?", self.path)
            if not match:
                return self.send(404, {"error": "Route not found."})
            identifier, action = match.groups()
            if post and action in ("resume", "stop"):
                return self.send(200, runner.start(identifier) if action == "resume" else runner.stop(identifier))
            if not post and action == "download":
                return self.send(200, runner.export(identifier), binary=True)
            if not post and action == "structures":
                run = runner.snapshot(identifier)
                files = [{"name": r["filename"], "text": (runner.path(identifier) / "structures" / r["filename"]).read_text()}
                         for r in run["records"]]
                return self.send(200, files)
            if not post and action is None:
                return self.send(200, runner.snapshot(identifier))
            self.send(405, {"error": "Method not allowed."})
        except FileNotFoundError:
            self.send(404, {"error": "Run or saved file not found."})
        except (ValueError, TypeError, KeyError) as error:
            self.send(400, {"error": str(error)[:500]})
        except Exception as error:
            self.send(500, {"error": f"Local runner error ({type(error).__name__}). Check the local run folder."})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--colabfold-python")
    parser.add_argument("--esm-python")
    parser.add_argument("--af3-python")
    parser.add_argument("--af3-source-dir", type=Path)
    parser.add_argument("--af3-model-dir", type=Path)
    parser.add_argument("--af3-db-dir", type=Path)
    parser.add_argument("--data-dir", type=Path, default=Path.home() / ".local" / "amyloid-predictions")
    parser.add_argument("--origin", action="append", default=[])
    args = parser.parse_args()
    interpreters = {engine: interpreter_path(path) for engine, path in (
        ("colabfold", args.colabfold_python), ("esmfold2_full", args.esm_python)) if path}
    if args.af3_python:
        interpreters.update({key: interpreter_path(args.af3_python) for key in AF3_ENGINES})
    af3_paths = {key: path.expanduser().resolve() for key, path in (
        ("source", args.af3_source_dir), ("model", args.af3_model_dir), ("db", args.af3_db_dir)) if path}
    server = ThreadingHTTPServer(("127.0.0.1", 8766), Handler)
    server.runner = Runner(args.data_dir, interpreters, af3_paths)
    server.token = secrets.token_urlsafe(32)
    server.origins = set(args.origin) | {"https://prameshsharma.com", "https://www.prameshsharma.com",
                                       "http://localhost:3000", "http://127.0.0.1:3000"}
    print("Local GPU runner: http://127.0.0.1:8766", flush=True)
    print("Connection token (paste only into your website's local runner field):", server.token, flush=True)
    print("Run folders:", server.runner.directory, flush=True)
    def interrupt(_signum, _frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupt)
    signal.signal(signal.SIGHUP, interrupt)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        if server.runner.active:
            server.runner.stop(server.runner.active)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
