import { cpuSurface, compareCounts, createGpuSurface } from './surface.mjs';

const send = (kind, data) => postMessage({ kind, ...data });
const text = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};
const binary = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

onmessage = async ({ data: settings }) => {
  let gpu;
  try {
    const base = '/public/tools/amyloid-device/v1/';
    const engine = JSON.parse(await text(`${base}engine.json`));
    const { loadPyodide } = await import('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs');
    const start = performance.now();
    send('log', { message: 'Loading the pinned CPU runtime' });
    const python = await loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/', stdout() {}, stderr() {} });
    await python.loadPackage(['numpy', 'biopython', 'freesasa'], { checkIntegrity: true });
    python.unpackArchive(await binary(`${base}package.zip`), 'zip', { extractDir: '/research' });
    python.globals.set('_engine_json', JSON.stringify(engine));
    python.globals.set('_settings_json', '{}');
    python.globals.set('_batch_enabled', false);
    python.registerJsModule('device_progress', { report() {} });
    python.registerJsModule('benchmark_surface', { run_cpu: data => JSON.stringify(Array.from(cpuSurface(JSON.parse(data)))) });
    await python.runPythonAsync("import sys\nsys.path.insert(0, '/research')");
    await python.runPythonAsync(await text(`${base}analysis.py`));
    await python.runPythonAsync('validate_versions()');
    await python.runPythonAsync(await text('/experiments/amyloid-gpu/profile.py'));
    python.FS.mkdirTree('/device/inputs');
    const runtime_setup_ms = performance.now() - start;
    gpu = await createGpuSurface(await text('/experiments/amyloid-gpu/surface.wgsl'));
    send('metadata', { metadata: { runtime_setup_ms, engine, gpu: { available: gpu.available, info: gpu.info, setup_ms: gpu.setup_ms, reason: gpu.reason }, cores: navigator.hardwareConcurrency, userAgent: navigator.userAgent } });
    const fixtures = settings.fixtures;
    const bytes = await Promise.all(fixtures.map(f => binary(`/public/${f.path}`)));
    async function runFixture(index, trial, warmup = false) {
      const fixture = fixtures[index];
      const id = `${fixture.id}-${warmup ? 'warmup' : trial}`;
      python.FS.writeFile(`/device/inputs/${id}.pdb`, bytes[index]);
      python.globals.set('_entry_json', JSON.stringify({ id, stored_name: `${id}.pdb`, filename: `${fixture.id}.pdb` }));
      send('log', { message: `${warmup ? 'Warmup' : `Trial ${trial + 1}`} ${fixture.id}: unchanged CPU pipeline` });
      const profile = JSON.parse(await python.runPythonAsync('profile_entry(_entry_json)'));
      if (warmup) {
        // Warm both implementations using exactly the same real structure.
        const payload = JSON.parse(await python.runPythonAsync('prepare_surfaces()'));
        for (const surface of payload.surfaces) {
          cpuSurface(surface);
          if (gpu.available) await gpu.run(surface);
        }
        await python.runPythonAsync('release_descriptor(_entry_json)');
        return;
      }
      const transferStart = performance.now();
      const payload = JSON.parse(await python.runPythonAsync('prepare_surfaces()'));
      const prepare_and_transfer_ms = performance.now() - transferStart;
      const surfaceResults = [];
      for (const [surfaceIndex, surface] of payload.surfaces.entries()) {
        const measurements = [];
        for (let repeat = 0; repeat < settings.kernelRepeats; repeat++) {
          // Rotate the short kernel tests to avoid a fixed CPU/GPU ordering bias.
          const order = (repeat + trial) % 2 ? ['gpu', 'js'] : ['js', 'gpu'];
          const result = {};
          for (const kind of order) {
            if (kind === 'gpu') {
              if (!gpu.available) continue;
              const measured = await gpu.run(surface);
              result.gpu = { total_ms: measured.total_ms, upload_enqueue_ms: measured.upload_enqueue_ms, parity: compareCounts(measured.counts, surface.expected) };
            } else {
              const started = performance.now();
              const counts = cpuSurface(surface);
              result.js = { total_ms: performance.now() - started, parity: compareCounts(counts, surface.expected) };
            }
          }
          measurements.push(result);
        }
        surfaceResults.push({ surfaceIndex, atoms: surface.atoms.length / 4, spherePoints: surface.points.length / 4, neighborPairs: surface.neighbors.length / 2, config: surface.config, measurements });
      }
      const originalFingerprints = JSON.parse(await python.runPythonAsync('scientific_fingerprints(_entry_json)'));
      await python.runPythonAsync('release_descriptor(_entry_json)');
      // This is a fresh complete descriptor run, with the same IDs and no results cache.
      // The Python -> JS -> Python transfer, neighbor preparation, and file exports
      // are included. Only the sphere visibility loop uses the experimental JS CPU.
      python.FS.writeFile(`/device/inputs/${id}.pdb`, bytes[index]);
      const cpuProfile = JSON.parse(await python.runPythonAsync('profile_js_entry(_entry_json)'));
      const cpuFingerprints = JSON.parse(await python.runPythonAsync('scientific_fingerprints(_entry_json)'));
      const mismatchedFiles = [...new Set([...Object.keys(originalFingerprints), ...Object.keys(cpuFingerprints)])].filter(name => originalFingerprints[name] !== cpuFingerprints[name]);
      send('trial', { trial: { fixture, trial, profile, preparation_ms: payload.preparation_ms, prepare_and_transfer_ms, surfaces: surfaceResults, optimized_cpu: { profile: cpuProfile, mismatchedFiles, fingerprints: cpuFingerprints, originalFingerprints } } });
      await python.runPythonAsync('release_descriptor(_entry_json)');
    }
    await runFixture(0, 0, true);
    for (let trial = 0; trial < settings.repeats; trial++) {
      for (let k = 0; k < fixtures.length; k++) await runFixture((k + trial) % fixtures.length, trial);
    }
    send('log', { message: 'Checking cutoff, isolated atom, and translated coordinate edge cases' });
    const boundaryCases = JSON.parse(await python.runPythonAsync('boundary_surfaces()'));
    for (const { name, surface } of boundaryCases) {
      const js = compareCounts(cpuSurface(surface), surface.expected);
      const gpuParity = gpu.available ? compareCounts((await gpu.run(surface)).counts, surface.expected) : null;
      send('validation', { validation: { name, js, gpu: gpuParity } });
    }
    // Exercise the actual no-adapter branch, then use the CPU kernel.
    const originalGpu = navigator.gpu;
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
    const unavailable = await createGpuSurface('');
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: originalGpu });
    if (unavailable.available) throw new Error('No-GPU detection failed');
    send('validation', { validation: { name: 'no_webgpu_cpu_fallback', selected: unavailable.available ? 'gpu' : 'cpu', js: compareCounts(cpuSurface(boundaryCases[2].surface), boundaryCases[2].surface.expected) } });
    send('done', {});
  } catch (error) { send('error', { message: error.stack || String(error) }); }
  finally { gpu?.destroy?.(); }
};
