"""Produce a readable report from completed raw benchmark results."""
import json
from pathlib import Path
from statistics import median
import sys


data = json.loads(Path(sys.argv[1]).read_text())
assert data.get("complete") and not data.get("error"), "Benchmark did not finish"
expected_trials = data["settings"]["repeats"] * len(data["settings"]["fixtures"])
assert len(data["trials"]) == expected_trials
assert all(not trial["optimized_cpu"]["mismatchedFiles"] for trial in data["trials"])
assert all(case["js"]["differentStates"] == 0 for case in data["validations"])
assert any(case["name"] == "no_webgpu_cpu_fallback" and case["selected"] == "cpu" for case in data["validations"])

rows = []
for fixture in data["settings"]["fixtures"]:
    trials = [trial for trial in data["trials"] if trial["fixture"]["id"] == fixture["id"]]
    kernels = [measurement for trial in trials for surface in trial["surfaces"] for measurement in surface["measurements"]]
    current = median(t["profile"]["total_ms"] for t in trials)
    optimized = median(t["optimized_cpu"]["profile"]["total_ms"] for t in trials)
    surface = median(t["profile"]["stages"]["surface_ms"] for t in trials)
    preparation = median(t["prepare_and_transfer_ms"] for t in trials)
    gpu = median(m["gpu"]["total_ms"] for m in kernels) if all("gpu" in m for m in kernels) else None
    # All current fixtures make one call. Do not silently misestimate future fixtures.
    assert all(t["profile"]["surface_calls"] == 1 for t in trials)
    projected = current - surface + preparation + gpu if gpu is not None else None
    rows.append({
        "fixture": fixture["id"], "atoms": trials[0]["surfaces"][0]["atoms"],
        "current_ms": current, "optimized_cpu_ms": optimized, "speedup": current / optimized,
        "current_surface_ms": surface, "surface_share": surface / current,
        "preparation_and_transfer_ms": preparation,
        "js_kernel_ms": median(m["js"]["total_ms"] for m in kernels), "gpu_round_trip_ms": gpu,
        "projected_gpu_descriptor_ms": projected,
        "projected_reduction_vs_optimized_cpu": (optimized - projected) / optimized if projected is not None else None,
        "gpu_different_states": sum(m["gpu"]["parity"]["differentStates"] for m in kernels if "gpu" in m),
        "original_range_ms": [min(t["profile"]["total_ms"] for t in trials), max(t["profile"]["total_ms"] for t in trials)],
        "optimized_cpu_range_ms": [min(t["optimized_cpu"]["profile"]["total_ms"] for t in trials), max(t["optimized_cpu"]["profile"]["total_ms"] for t in trials)],
    })

hardware = data["hardware"]
meta = data["metadata"]
real_gpu_discrepancies = sum(row["gpu_different_states"] for row in rows)
boundary_differences = [case for case in data["validations"] if case.get("gpu") and case["gpu"]["differentStates"]]
lines = [
    "Amyloid Browser Acceleration Benchmark | November 29, 2026",
    "",
    "Recommendation: optimize the energetics surface loop on CPU first. It offers",
    "a substantial measured improvement without requiring a GPU. A GPU surface",
    "backend is a possible second step; migrating the whole pipeline is not",
    "justified by these measurements.",
    "",
    f"Hardware: {hardware['cpu']}; {hardware['logicalCores']} logical cores; {hardware['ramGiB']:g} GiB RAM.",
    f"Browser: {meta['userAgent']}",
    f"GPU: {json.dumps(meta['gpu'])}",
    f"CPU runtime setup: {meta['runtime_setup_ms'] / 1000:.2f} s (excluded below).",
    "",
    "MEASURED COMPLETE DESCRIPTOR RUNS (median of three trials, one CPU worker)",
    "Includes parsing, all descriptor stages, warnings, and component report files.",
    "Excludes startup, ZIP packaging, UI, pairwise MM-align, and HDBSCAN.",
    "",
    "Fixture            Energy Atoms   Current CPU   Optimized CPU   Speedup",
]
for row in rows:
    lines.append(f"{row['fixture']:19s}{row['atoms']:>8d}{row['current_ms']/1000:>14.3f}s{row['optimized_cpu_ms']/1000:>15.3f}s{row['speedup']:>10.2f}x")
lines += ["", "SURFACE CALCULATION (median; milliseconds)",
          "GPU includes allocation, upload, dispatch, synchronization, and readback.",
          "Neighbor construction and Python/JS transfer must be added to both kernels.",
          "", "Fixture             Original Surface   JS Kernel   GPU Round Trip   Prepare/Transfer"]
for row in rows:
    gpu = f"{row['gpu_round_trip_ms']:.2f}" if row['gpu_round_trip_ms'] is not None else "Unavailable"
    lines.append(f"{row['fixture']:19s}{row['current_surface_ms']:>17.2f}{row['js_kernel_ms']:>12.2f}{gpu:>17s}{row['preparation_and_transfer_ms']:>19.2f}")
lines += ["", "PROJECTED GPU DESCRIPTOR TIMES (estimates, NOT measured integrated runs)"]
for row in rows:
    if row['projected_gpu_descriptor_ms'] is not None:
        lines.append(f"{row['fixture']}: {row['projected_gpu_descriptor_ms']/1000:.3f} s; {100*row['projected_reduction_vs_optimized_cpu']:.1f}% less than the measured optimized CPU run.")
lines += [
    "Formula: current total - current surface + prepare/transfer + GPU round trip.",
    "The async integration and final result transfer into Python have not been",
    "implemented for GPU. These figures are feasibility estimates, not promised",
    "website timings. GPU initialization is separate and reduces gains on short runs.",
    "",
    "NUMERICAL VALIDATION",
    f"All {expected_trials} optimized CPU runs matched all original component JSON/CSV",
    "fingerprints after excluding energy timestamps and their derived checksums.",
    "No scientific numeric differences were ignored or rounded. Manifest operational",
    "metadata was excluded; exported scientific component files were compared.",
    f"Real structure GPU point-count discrepancies across all trials: {real_gpu_discrepancies}.",
    f"Synthetic GPU stress cases with discrepancies: {len(boundary_differences)}.",
]
for case in boundary_differences:
    lines.append(f"  {case['name']}: {json.dumps(case['gpu'])}")
lines += [
    "All CPU numerical stress cases matched. The missing-WebGPU path selected CPU.",
    "GPU float32 coordinates and cutoff decisions require precision handling and",
    "more validation before use in scoring. Agreement on three structures is not",
    "proof that rankings and thresholds will remain unchanged on other inputs.",
    "",
    "METHOD AND LIMITATIONS",
    "Three public structures: two predicted-coordinate package fixtures (2BEG and",
    "6QJH) and one deposited 2LMN fibril model. Energy atoms exclude hydrogens.",
    "One unmeasured warmup. Three measured trials per structure; rotated fixture",
    "order. Three kernel repeats per trial with alternating CPU/GPU order. Each",
    "original full descriptor run precedes its optimized CPU run. Measurements",
    "were serial, not concurrent. Raw variability is included in the JSON file.",
    "The identical 1,000 sphere points, radii, neighbor ordering, local shielding",
    "predicates, and float64 area arithmetic are retained. Only point visibility",
    "was ported. The current pinned package remains unchanged in the website.",
    "",
    "This does not benchmark a 125-structure batch or four CPU workers against a",
    "shared GPU. It does not accelerate or validate GPU MM-align, HDBSCAN, or",
    "candidate selection. Pairwise comparisons can dominate large batches, so",
    "descriptor speedups must not be presented as whole-batch speedups.",
    "Only this Mac and browser were tested. Other GPUs, phones, operating systems,",
    "and device-loss behavior need separate testing before production deployment.",
    "",
    "Reproduce: node experiments/amyloid-gpu/run.mjs",
    "Summarize: python3 experiments/amyloid-gpu/summarize.py <raw-json> <report-txt>",
    "See experiments/amyloid-gpu/README.txt for scope and attribution.",
    "No production routes, scientific code, runtime assets, or settings changed.",
]
Path(sys.argv[2]).write_text("\n".join(lines) + "\n")
print(json.dumps(rows, indent=2))
