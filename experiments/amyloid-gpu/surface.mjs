// Benchmark-only implementations. These do not replace production calculations.
export function cpuSurface(data) {
  const { atoms, points, offsets, neighbors } = data;
  const counts = new Uint32Array(atoms.length);
  for (let i = 0; i < atoms.length / 4; i++) {
    const a = i * 4, radius = atoms[a + 3];
    let totalFull = 0, totalChain = 0, totalLocal = 0;
    for (let k = 0; k < points.length; k += 4) {
      const x = atoms[a] + points[k] * radius;
      const y = atoms[a + 1] + points[k + 1] * radius;
      const z = atoms[a + 2] + points[k + 2] * radius;
      let full = false, chain = false, local = false;
      for (let n = offsets[i]; n < offsets[i + 1]; n++) {
        const b = neighbors[n * 2] * 4, flags = neighbors[n * 2 + 1];
        const dx = x - atoms[b], dy = y - atoms[b + 1], dz = z - atoms[b + 2];
        if (dx * dx + dy * dy + dz * dz >= atoms[b + 3] * atoms[b + 3]) continue;
        full = true;
        chain ||= Boolean(flags & 1);
        local ||= Boolean(flags & 2);
        if (chain && local) break;
      }
      totalFull += !full;
      totalChain += !chain;
      totalLocal += !local;
    }
    counts[a] = totalFull;
    counts[a + 1] = totalChain;
    counts[a + 2] = totalLocal;
  }
  return counts;
}

export function compareCounts(actual, expected) {
  if (actual.length !== expected.length) throw new Error('Point count array length mismatch');
  let differentStates = 0, maxPointDelta = 0;
  const differentAtoms = new Set();
  for (let i = 0; i < actual.length; i++) {
    const delta = Math.abs(actual[i] - expected[i]);
    if (delta) { differentStates++; differentAtoms.add(Math.floor(i / 4)); }
    maxPointDelta = Math.max(maxPointDelta, delta);
  }
  return { differentStates, differentAtoms: differentAtoms.size, maxPointDelta };
}

export async function createGpuSurface(code) {
  const started = performance.now();
  if (!navigator.gpu) return { available: false, reason: 'WebGPU unavailable' };
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return { available: false, reason: 'No WebGPU adapter' };
  const device = await adapter.requestDevice();
  let lost;
  device.lost.then(info => { lost = info.message || info.reason; });
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  const shader = device.createShaderModule({ code });
  const compilation = await shader.getCompilationInfo();
  const failures = compilation.messages.filter(m => m.type === 'error');
  if (failures.length) throw new Error(failures.map(m => m.message).join('\n'));
  const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: shader, entryPoint: 'main' } });
  const info = adapter.info;
  return {
    available: true,
    info: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter },
    setup_ms: performance.now() - started,
    async run(data) {
      if (lost) throw new Error(`GPU lost: ${lost}`);
      const start = performance.now();
      const buffers = [];
      try {
        const sources = [new Float32Array(data.atoms), new Float32Array(data.points), new Uint32Array(data.offsets), new Uint32Array(data.neighbors)];
        for (const source of sources) {
          // Even an empty neighbor list needs space for one vec2 storage element.
          const buffer = device.createBuffer({ size: Math.max(16, source.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
          device.queue.writeBuffer(buffer, 0, source);
          buffers.push(buffer);
        }
        const bytes = data.atoms.length * 4;
        const output = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
        const readback = device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        buffers.push(output, readback);
        const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: buffers.slice(0, 5).map((buffer, binding) => ({ binding, resource: { buffer } })) });
        const upload_ms = performance.now() - start;
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(data.atoms.length / 4);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, readback, 0, bytes);
        device.queue.submit([encoder.finish()]);
        await readback.mapAsync(GPUMapMode.READ);
        const counts = new Uint32Array(readback.getMappedRange().slice(0));
        readback.unmap();
        if (lost || errors.length) throw new Error(lost || errors.join('; '));
        return { counts, total_ms: performance.now() - start, upload_enqueue_ms: upload_ms };
      } finally { buffers.forEach(buffer => buffer.destroy()); }
    },
    destroy() { device.destroy(); },
  };
}
