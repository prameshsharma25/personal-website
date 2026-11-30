"""Benchmark hooks only. Never imported by the website or its analysis workers."""
import importlib
import json
import time
from dataclasses import asdict
from functools import wraps

from amyloid_cross_check.energetics import surface
from amyloid_cross_check.energetics.model import EnergyConfig
from amyloid_cross_check.energetics.model import Atom, SASAStateSet
from amyloid_cross_check.energetics.parameters import SOURCE_VERSION

TIMINGS = {}
CAPTURED = []
HOOKS = []


def timed(module_name, name, label, capture=False):
    module = importlib.import_module(module_name)
    original = getattr(module, name)

    @wraps(original)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        result = original(*args, **kwargs)
        duration = (time.perf_counter() - start) * 1000
        TIMINGS.setdefault(label, []).append(duration)
        if capture:
            CAPTURED.append((args[0], kwargs.get("config") or EnergyConfig(), result))
        return result

    HOOKS.append((module, name, original))
    setattr(module, name, wrapper)


timed("amyloid_cross_check.common.orchestrator", "analyze_assembly", "quality_ms")
timed("amyloid_cross_check.geometry.score_geometry", "score_geometry", "geometry_ms")
timed("amyloid_cross_check.interface_dryness", "score_packing", "packing_ms")
timed("amyloid_cross_check.energetics.scoring", "score_sawaya", "energetics_ms")
timed("amyloid_cross_check.common.contacts", "_pair_contacts", "contacts_ms")
timed("amyloid_cross_check.energetics.scoring", "calculate_sawaya_surface", "surface_ms", True)


def profile_entry(entry_json):
    TIMINGS.clear()
    CAPTURED.clear()
    started = time.perf_counter()
    result = json.loads(analyze_entry(entry_json))
    total = (time.perf_counter() - started) * 1000
    if result["state"] != "complete":
        raise RuntimeError(json.dumps(result))
    return json.dumps({
        "total_ms": total,
        "stages": {key: sum(values) for key, values in TIMINGS.items()},
        "surface_calls": len(CAPTURED),
        "result": result,
    })


def surface_payload(assembly, config, expected=None):
    """Same grid, candidate order, local shielding predicate, and sphere points."""
    radii = surface._expanded_radii(assembly, config.probe_radius)
    cell_size = 2 * max(radii)
    cells = surface._grid(assembly, cell_size)
    neighbors, offsets = [], [0]
    for i, atom in enumerate(assembly):
        for j in surface._nearby_indices(atom, cells, cell_size):
            if i == j:
                continue
            other = assembly[j]
            dx, dy, dz = atom.x - other.x, atom.y - other.y, atom.z - other.z
            cutoff = radii[i] + radii[j]
            if dx * dx + dy * dy + dz * dz < cutoff * cutoff:
                flags = int(atom.chain_id == other.chain_id) | (int(surface.is_local_reference_neighbor(atom, other)) << 1)
                neighbors.extend([j, flags])
        offsets.append(len(neighbors) // 2)
    counts = []
    if expected is not None:
        for i, radius in enumerate(radii):
            area = 4 * 3.1415 * radius * radius / config.sphere_points
            counts.extend([round(expected.assembly[i] / area), round(expected.isolated_folded[i] / area), round(expected.exposed_local[i] / area), 0])
    return {
        "atoms": [value for i, atom in enumerate(assembly) for value in (atom.x, atom.y, atom.z, radii[i])],
        "points": [v for point in surface.golden_spiral_points(config.sphere_points) for v in (*point, 0)],
        "neighbors": neighbors,
        "offsets": offsets,
        "expected": counts,
        "config": asdict(config),
    }

def prepare_surfaces():
    start = time.perf_counter()
    payloads = [surface_payload(assembly, config, expected) for assembly, config, expected in CAPTURED]
    # Serialization and the Python -> JS crossing are measured by the JS caller.
    return json.dumps({"preparation_ms": (time.perf_counter() - start) * 1000, "surfaces": payloads})


def js_surface(assembly, reference_state=None, config=None):
    from benchmark_surface import run_cpu
    start = time.perf_counter()
    config = config or EnergyConfig()
    data = surface_payload(assembly, config)
    counts = json.loads(run_cpu(json.dumps(data)))
    radii = surface._expanded_radii(assembly, config.probe_radius)
    full, chain, local = [], [], []
    for i, radius in enumerate(radii):
        area = 4.0 * 3.1415 * radius * radius / config.sphere_points
        full.append(counts[i * 4] * area)
        chain.append(counts[i * 4 + 1] * area)
        local.append(counts[i * 4 + 2] * area)
    result = SASAStateSet(local, chain, full, metadata={
        "engine": "internal_golden_spiral", "source": SOURCE_VERSION,
        "points_per_atom": config.sphere_points, "probe_radius_A": config.probe_radius,
        "radii": "Sawaya/areaimol element radii",
    })
    TIMINGS.setdefault("surface_ms", []).append((time.perf_counter() - start) * 1000)
    return result


def profile_js_entry(entry_json):
    module = importlib.import_module("amyloid_cross_check.energetics.scoring")
    original = module.calculate_sawaya_surface
    try:
        module.calculate_sawaya_surface = js_surface
        return profile_entry(entry_json)
    finally:
        module.calculate_sawaya_surface = original


def scientific_fingerprints(entry_json):
    """Compare all component JSON/CSV files. Only volatile energy timestamps differ."""
    import hashlib
    entry = json.loads(entry_json)
    folder = ARTIFACTS / entry["id"]
    canonical = {}
    documents = {}
    for path in sorted(folder.glob("*")):
        if path.suffix == ".json" and not path.name.endswith(".manifest.json"):
            document = json.loads(path.read_text())
            if path.name.endswith(".energy.json"):
                document.get("metadata", {}).pop("created_utc", None)
            documents[path.name] = document
        elif path.suffix == ".csv":
            canonical[path.name] = path.read_bytes()
    energy_name = next(name for name in documents if name.endswith(".energy.json"))
    energy_bytes = json.dumps(documents[energy_name], sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    for name, document in documents.items():
        if name.endswith(".gates.json"):
            document["component_inputs"]["energy"]["sha256"] = hashlib.sha256(energy_bytes).hexdigest()
        canonical[name] = json.dumps(document, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return json.dumps({name: hashlib.sha256(value).hexdigest() for name, value in canonical.items()})


def boundary_surfaces():
    """Float32 cutoff stress cases, separate from real structure timing trials."""
    config = EnergyConfig()
    def atom(i, x, y, z, chain="A", residue=1, name="CA"):
        return Atom(i + 1, name, "ALA", chain, residue, "", x, y, z, "C")
    cases = [
        ("isolated", [atom(0, 0, 0, 0)]),
        ("coincident", [atom(0, 0, 0, 0), atom(1, 0, 0, 0, "B")]),
        ("local_neighbors", [atom(0, 0, 0, 0), atom(1, 1, 1, 1, residue=2, name="N"), atom(2, 2, 1, 0, "B")]),
    ]
    radius = surface._expanded_radii([atom(0, 0, 0, 0)], 1.4)[0]
    point = surface.golden_spiral_points(1000)[0]
    for translation in [0, 100000]:
        for epsilon in [-1e-6, -1e-8, 0, 1e-8, 1e-6]:
            other = (translation + point[0] * radius + radius + epsilon, point[1] * radius, point[2] * radius)
            cases.append((f"boundary_{translation}_{epsilon}", [atom(0, translation, 0, 0), atom(1, *other, "B")]))
    return json.dumps([{"name": name, "surface": surface_payload(atoms, config, surface.calculate_sawaya_surface(atoms, config=config))} for name, atoms in cases])
